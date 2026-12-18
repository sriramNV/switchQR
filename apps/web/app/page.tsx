import { healthPath } from '@switchqr/shared';

export default function HomePage() {
  return (
    <main className="sheet">
      <h1>QR codes for print</h1>
      <p>
        A static QR code keeps the original address. An editable code lets you change the
        destination after printing.
      </p>
      <a className="sheet-link" href={healthPath}>
        Service health
      </a>
    </main>
  );
}
