import { Button } from '../components/ui/button';
import { DemoEntryLink } from '../components/demo-entry-link';
import { DownloadIcon } from '../components/ui/icons';
import { Notice } from '../components/ui/notice';
import { Panel } from '../components/ui/panel';
import { QRPreview } from '../components/ui/qr-preview';
import { RadioGroup } from '../components/ui/radio-group';
import { Select } from '../components/ui/select';
import { TextField } from '../components/ui/text-field';

export default function HomePage() {
  return (
    <main id="main-content" className="page">
      <div className="page__intro">
        <h1 className="page__title">QR codes for print</h1>
        <p className="page__lead">
          Print once, then change where the code points later. Fixed codes keep their address
          forever.
        </p>
        <div className="demo-row">
          <DemoEntryLink className="button button--primary">Open demo workspace</DemoEntryLink>
        </div>
      </div>

      <div className="generator">
        <Panel
          title="Code details"
          description="Set what the code will open and how you want to use it."
          className="generator__form"
        >
          <div className="generator__form-fields">
            <TextField
              label="Website address"
              name="destination"
              type="url"
              required
              placeholder="https://example.com/menu"
              hint="The page opens when someone scans the printed code."
            />
            <RadioGroup
              legend="Code type"
              name="code-type"
              defaultValue="static"
              options={[
                {
                  value: 'static',
                  label: 'Static',
                  description: 'Keeps the address you enter now.',
                },
                {
                  value: 'editable',
                  label: 'Editable',
                  description: 'Lets you change the destination after printing.',
                },
              ]}
            />
            <Select
              label="Download format"
              name="format"
              options={[
                { value: 'png', label: 'PNG, 1024 px' },
                { value: 'svg', label: 'SVG, vector' },
                { value: 'pdf', label: 'PDF, print sheet' },
              ]}
              hint="Download becomes available when QR generation is connected."
            />
            <Notice tone="info" title="Foundation preview">
              This page shows the shared layout and controls. QR generation and saving arrive in
              later features.
            </Notice>
          </div>
        </Panel>

        <Panel
          title="Live preview"
          description="The final code stays dark on white in every theme."
          className="generator__preview"
        >
          <QRPreview />
        </Panel>

        <Panel title="Download" className="generator__action">
          <div className="generator__download">
            <Button className="button--block" disabled aria-describedby="download-note">
              <DownloadIcon />
              Download QR
            </Button>
            <p id="download-note" className="generator__note">
              Download is disabled while the preview is illustrative.
            </p>
          </div>
        </Panel>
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
