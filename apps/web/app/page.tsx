import { DemoEntryLink } from '../components/demo-entry-link';
import { StaticQrGenerator } from '../components/static-qr-generator';

export default function HomePage() {
  return (
    <main id="main-content" className="page">
      <div className="page__intro">
        <h1 className="page__title">Create your QR code</h1>
        <p className="page__lead">
          Enter a website address and download a QR code in your browser. A Static code keeps a
          fixed address: it always opens the page you enter now.
        </p>
        <div className="demo-row">
          <DemoEntryLink className="button button--primary">Open demo workspace</DemoEntryLink>
        </div>
      </div>

      <div className="generator">
        <StaticQrGenerator />
      </div>

      <section className="supporting" aria-labelledby="after-printing-title">
        <h2 id="after-printing-title" className="supporting__title">
          What changes after printing?
        </h2>
        <div className="supporting__grid">
          <div className="supporting__item">
            <h3 className="supporting__subtitle">Static codes</h3>
            <p>
              The printed pattern stores the address you enter now. If the page moves, print a new
              code.
            </p>
          </div>
          <div className="supporting__item">
            <h3 className="supporting__subtitle">Editable codes</h3>
            <p>
              Keep one printed code and point it at a new address later while the same short link
              stays in place.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
