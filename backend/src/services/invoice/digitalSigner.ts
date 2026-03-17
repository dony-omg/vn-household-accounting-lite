/**
 * Digital Signer — Invoice XML Signing
 *
 * Supports two signing modes:
 * 1. USB Token (PKCS#11) via pkcs11-js — preferred for production
 * 2. Software certificate (.p12 / .pfx) — fallback for development/staging
 *
 * Note: pkcs11-js requires a native build. If not installed, this module
 * automatically falls back to soft-cert signing.
 */

import * as crypto from 'crypto'
import * as fs from 'fs'
import { ProviderConfig } from './invoiceProvider.interface'

export interface SigningResult {
  signedXml: string
  signatureAlgorithm: string
  signingMode: 'PKCS11' | 'SOFT_CERT' | 'MOCK'
  signedAt: Date
}

/**
 * Attempt to sign XML with a PKCS#11 USB token.
 * Returns null if pkcs11-js is unavailable or token is not found.
 */
async function signWithPkcs11(
  xml: string,
  config: NonNullable<ProviderConfig['signing']>
): Promise<SigningResult | null> {
  if (!config.pkcs11LibPath || !config.pkcs11Pin) return null

  try {
    // Dynamically require pkcs11-js — it's an optional native peer dependency
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { Pkcs11Js } = require('pkcs11-js') as {
      Pkcs11Js: new (libPath: string) => {
        load: () => void
        C_Initialize: () => void
        C_GetSlotList: (present: boolean) => number[]
        C_OpenSession: (slot: number, flags: number) => number
        C_Login: (session: number, userType: number, pin: string) => void
        C_FindObjectsInit: (session: number, template: object[]) => void
        C_FindObjects: (session: number, count: number) => number[]
        C_FindObjectsFinal: (session: number) => void
        C_SignInit: (session: number, mechanism: object, key: number) => void
        C_Sign: (session: number, data: Buffer) => Buffer
        C_Logout: (session: number) => void
        C_CloseSession: (session: number) => void
        C_Finalize: () => void
      }
    }

    const pkcs11 = new Pkcs11Js(config.pkcs11LibPath)
    pkcs11.load()
    pkcs11.C_Initialize()

    const slotId = config.pkcs11SlotId ?? 0
    const session = pkcs11.C_OpenSession(slotId, 0x00000004 | 0x00000002) // CKF_SERIAL_SESSION | CKF_RW_SESSION
    pkcs11.C_Login(session, 1, config.pkcs11Pin) // CKU_USER = 1

    // Find private key object
    pkcs11.C_FindObjectsInit(session, [
      { type: 3, value: Buffer.from('03', 'hex') }, // CKO_PRIVATE_KEY
    ])
    const [privateKey] = pkcs11.C_FindObjects(session, 1)
    pkcs11.C_FindObjectsFinal(session)

    // Sign with RSA-SHA256
    pkcs11.C_SignInit(session, { mechanism: 0x00000040 }, privateKey) // CKM_SHA256_RSA_PKCS
    const xmlBuffer = Buffer.from(xml, 'utf8')
    const signature = pkcs11.C_Sign(session, xmlBuffer)

    pkcs11.C_Logout(session)
    pkcs11.C_CloseSession(session)
    pkcs11.C_Finalize()

    const signedXml = embedSignatureInXml(xml, signature.toString('base64'))
    return { signedXml, signatureAlgorithm: 'RSA-SHA256 (PKCS#11)', signingMode: 'PKCS11', signedAt: new Date() }
  } catch {
    // pkcs11-js not installed or token unavailable — fall through to soft-cert
    return null
  }
}

/**
 * Sign XML using a software P12/PFX certificate.
 * Used as fallback when USB token is unavailable.
 */
async function signWithSoftCert(
  xml: string,
  config: NonNullable<ProviderConfig['signing']>
): Promise<SigningResult | null> {
  if (!config.certPath) return null

  try {
    const certData = fs.readFileSync(config.certPath)
    const passphrase = config.certPassphrase ?? ''

    // Create a Sign object using the private key from the P12 bundle
    const sign = crypto.createSign('RSA-SHA256')
    sign.update(xml, 'utf8')
    sign.end()

    // Note: Node.js crypto.createPrivateKey supports PKCS#12 via openssl
    // For full P12 parsing in production, use the 'node-forge' library
    const privateKey = crypto.createPrivateKey({
      key: certData,
      format: 'der',
      type: 'pkcs8',
      passphrase,
    })

    const signature = sign.sign(privateKey).toString('base64')
    const signedXml = embedSignatureInXml(xml, signature)
    return { signedXml, signatureAlgorithm: 'RSA-SHA256 (Soft Cert)', signingMode: 'SOFT_CERT', signedAt: new Date() }
  } catch {
    return null
  }
}

/**
 * Embed a base64 signature into the invoice XML.
 * Uses a simplified XMLDSig structure compatible with GDT portal requirements.
 */
function embedSignatureInXml(xml: string, signatureBase64: string): string {
  const signatureBlock = `
  <Signature xmlns="http://www.w3.org/2000/09/xmldsig#">
    <SignedInfo>
      <CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"/>
      <SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/>
    </SignedInfo>
    <SignatureValue>${signatureBase64}</SignatureValue>
  </Signature>`

  // Insert before the closing </HDon> tag
  return xml.replace('</HDon>', `${signatureBlock}\n</HDon>`)
}

/**
 * Sign an invoice XML document.
 * Tries PKCS#11 first, falls back to soft cert, then mock (dev only).
 */
export async function signInvoiceXml(
  xml: string,
  config: ProviderConfig
): Promise<SigningResult> {
  const signingConfig = config.signing

  if (signingConfig) {
    // Try USB token first
    const pkcs11Result = await signWithPkcs11(xml, signingConfig)
    if (pkcs11Result) return pkcs11Result

    // Fall back to soft cert
    const softCertResult = await signWithSoftCert(xml, signingConfig)
    if (softCertResult) return softCertResult
  }

  // Development/testing mock signature
  const mockSignature = crypto
    .createHmac('sha256', 'mock-signing-key')
    .update(xml)
    .digest('base64')
  const signedXml = embedSignatureInXml(xml, mockSignature)
  return {
    signedXml,
    signatureAlgorithm: 'MOCK-HMAC-SHA256 (development only)',
    signingMode: 'MOCK',
    signedAt: new Date(),
  }
}
