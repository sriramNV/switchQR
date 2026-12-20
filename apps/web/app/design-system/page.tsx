import { Button } from '../../components/ui/button';
import { Dialog } from '../../components/ui/dialog';
import { Notice } from '../../components/ui/notice';
import { Panel } from '../../components/ui/panel';
import { QRPreview } from '../../components/ui/qr-preview';
import { RadioGroup } from '../../components/ui/radio-group';
import { Select } from '../../components/ui/select';
import { StatusBadge } from '../../components/ui/status-badge';
import { TextField } from '../../components/ui/text-field';

export default function DesignSystemPage() {
  return (
    <main id="main-content" className="page">
      <div className="page__intro">
        <h1 className="page__title">Design system</h1>
        <p className="page__lead">
          Shared controls, feedback and layout states for SwitchQR. Every control uses native
          semantics and tokens for both themes.
        </p>
      </div>

      <div className="demo-grid">
        <Panel
          title="Controls"
          description="Buttons and fields have hover, focus, active, disabled and error states."
        >
          <div className="demo-stack">
            <div className="demo-row" aria-label="Button variants">
              <Button>Primary action</Button>
              <Button variant="secondary">Secondary action</Button>
              <Button variant="quiet">Quiet action</Button>
            </div>
            <div className="demo-row" aria-label="Button states">
              <Button disabled>Disabled action</Button>
              <Button loading>Save changes</Button>
            </div>
            <div className="demo-fields">
              <TextField
                label="Website address"
                name="demo-destination"
                type="url"
                defaultValue="https://example.com/menu"
                hint="Shown with a hint below the field."
              />
              <TextField
                label="Email address"
                name="demo-email"
                type="email"
                defaultValue="not-an-email"
                error="Enter a full email address, like name@example.com."
              />
              <TextField
                label="Account name"
                name="demo-account"
                defaultValue="Demo workspace"
                disabled
                hint="Disabled fields stay readable and exclude pointer input."
              />
              <Select
                label="Plan"
                name="demo-plan"
                defaultValue="pro"
                options={[
                  { value: 'free', label: 'Free' },
                  { value: 'pro', label: 'Pro' },
                ]}
                hint="Native select with a visible label."
              />
              <Select
                label="Region"
                name="demo-region"
                defaultValue=""
                options={[
                  { value: '', label: 'Select a region' },
                  { value: 'eu', label: 'European Union' },
                  { value: 'us', label: 'United States' },
                ]}
                hint="Region changes where new codes are stored."
                error="Select a region before saving."
              />
              <RadioGroup
                legend="Code type"
                name="demo-code-type"
                defaultValue="editable"
                options={[
                  {
                    value: 'static',
                    label: 'Static',
                    description: 'Keeps one fixed address.',
                  },
                  {
                    value: 'editable',
                    label: 'Editable',
                    description: 'Allows the destination to change later.',
                  },
                ]}
              />
              <RadioGroup
                legend="Locked code type"
                name="demo-code-type-disabled"
                defaultValue="static"
                disabled
                hint="Disabled choices stay visible and do not accept input."
                options={[
                  {
                    value: 'static',
                    label: 'Static',
                    description: 'Keeps one fixed address.',
                  },
                  {
                    value: 'editable',
                    label: 'Editable',
                    description: 'Allows the destination to change later.',
                  },
                ]}
              />
              <RadioGroup
                legend="Code type with error"
                name="demo-code-type-error"
                hint="You can change this choice before saving."
                error="Choose a code type to continue."
                options={[
                  {
                    value: 'static',
                    label: 'Static',
                    description: 'Keeps one fixed address.',
                  },
                  {
                    value: 'editable',
                    label: 'Editable',
                    description: 'Allows the destination to change later.',
                  },
                ]}
              />
            </div>
          </div>
        </Panel>

        <Panel
          title="Feedback"
          description="Status labels and notices pair text with an icon and tone."
        >
          <div className="demo-stack">
            <div className="demo-row" aria-label="Status badges">
              <StatusBadge tone="success">Active</StatusBadge>
              <StatusBadge tone="warning">Paused</StatusBadge>
              <StatusBadge tone="error">Restricted</StatusBadge>
              <StatusBadge tone="info">Demo mode</StatusBadge>
              <StatusBadge>Draft</StatusBadge>
            </div>
            <Notice tone="info" title="Demo mode">
              Changes stay in local storage and never reach a hosted service.
            </Notice>
            <Notice tone="success" title="Destination updated">
              Your printed QR still works.
            </Notice>
            <Notice tone="warning" title="Paused code">
              Printed codes will stop forwarding until this code resumes.
            </Notice>
            <Notice tone="error" title="Save failed">
              The previous destination is unchanged. Try saving again.
            </Notice>
          </div>
        </Panel>

        <Panel
          title="Dialog"
          description="Native dialog with focus containment and Escape support."
        >
          <div className="demo-stack">
            <p className="demo-copy">
              Opening the dialog moves focus inside. Escape or either button closes it and returns
              focus to the trigger.
            </p>
            <form>
              <Dialog
                triggerLabel="Open dialog example"
                title="Pause this code?"
                description="Existing printed codes will stop forwarding until you resume the code."
                confirmLabel="Pause code"
                cancelLabel="Keep active"
              >
                <Notice tone="warning" title="Before you pause">
                  Anyone scanning the printed code will see an unavailable page.
                </Notice>
                <RadioGroup
                  legend="Locked code type inside dialog"
                  name="dialog-locked-code-type"
                  defaultValue="static"
                  disabled
                  options={[
                    {
                      value: 'static',
                      label: 'Static',
                      description: 'Keeps one fixed address.',
                    },
                    {
                      value: 'editable',
                      label: 'Editable',
                      description: 'Allows the destination to change later.',
                    },
                  ]}
                />
                <RadioGroup
                  legend="Code type inside dialog"
                  name="dialog-code-type"
                  defaultValue="editable"
                  hint="Only the selected choice takes one keyboard stop."
                  options={[
                    {
                      value: 'static',
                      label: 'Static',
                      description: 'Keeps one fixed address.',
                    },
                    {
                      value: 'editable',
                      label: 'Editable',
                      description: 'Allows the destination to change later.',
                    },
                  ]}
                />
              </Dialog>
            </form>
          </div>
        </Panel>

        <Panel
          title="QR preview"
          description="The preview surface stays white with dark placeholder content in both themes."
        >
          <QRPreview caption="Shared preview component using the four module clear margin." />
        </Panel>
      </div>
    </main>
  );
}
