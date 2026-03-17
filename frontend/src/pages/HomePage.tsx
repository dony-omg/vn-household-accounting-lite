import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function HomePage() {
  useDocumentTitle('Home');

  return (
    <div>
      <h1>Welcome to VN Household Accounting Lite</h1>
      <p>
        A lightweight accounting solution for Vietnamese household businesses (HKD), designed to
        automate revenue and expense tracking in compliance with Circular 88/2021/TT-BTC.
      </p>
    </div>
  );
}
