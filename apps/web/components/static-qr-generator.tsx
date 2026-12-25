'use client';

import { useEffect, useId, useRef, useState } from 'react';
import {
  CAPACITY_MESSAGE,
  DEFAULT_FORMAT,
  DEFAULT_SIZE,
  EXPORT_FAILURE_MESSAGE,
  QrCapacityError,
  QR_SIZES,
  createQrExport,
  exceedsQrCapacity,
  formatSummary,
  renderQrSvg,
  triggerDownload,
  validateAddress,
  type QrFormat,
  type QrSize,
} from '../lib/qr-encoder';
import { useEditableDraft } from './use-editable-draft';
import { Button } from './ui/button';
import { trapDialogFocus } from './ui/dialog';
import { DownloadIcon } from './ui/icons';
import { Notice } from './ui/notice';
import { Panel } from './ui/panel';
import { QRPreview } from './ui/qr-preview';
import { RadioGroup } from './ui/radio-group';
import { Select } from './ui/select';
import { TextField } from './ui/text-field';
import type { Tone } from './ui/status-badge';

type Mode = 'static' | 'editable';

type PreviewState =
  | { key: string; status: 'rendering' }
  | { key: string; status: 'ready'; value: string; svg: string }
  | { key: string; status: 'capacity' }
  | { key: string; status: 'failed' };

type VisiblePreview =
  | { kind: 'editable' }
  | { kind: 'empty' }
  | { kind: 'invalid'; message: string }
  | { kind: 'rendering'; value: string }
  | { kind: 'ready'; value: string; svg: string }
  | { kind: 'capacity'; value: string }
  | { kind: 'failed'; value: string };

type EnlargeState =
  | { status: 'idle' }
  | { status: 'loading'; url: string }
  | { status: 'ready'; url: string }
  | { status: 'failed' };

const MODE_OPTIONS = [
  {
    value: 'static',
    label: 'Static',
    description:
      'The printed address is fixed. A Static code always opens the address you enter now.',
  },
  {
    value: 'editable',
    label: 'Editable',
    description:
      'Free account required. Change the destination after printing while the printed code stays the same.',
  },
] as const;

const FORMAT_OPTIONS = [
  { value: 'png', label: 'PNG, raster image' },
  { value: 'svg', label: 'SVG, scalable vector' },
] as const;

const SIZE_OPTIONS = QR_SIZES.map(size => ({
  value: String(size),
  label: `${size} × ${size} px`,
}));

function requestKey(mode: Mode, address: string): string {
  return `${mode}\u0000${address}`;
}

function isQrFormat(value: string): value is QrFormat {
  return value === 'png' || value === 'svg';
}

function isQrSize(value: number): value is QrSize {
  return QR_SIZES.some(size => size === value);
}

const SUMMARY_CHARACTER_LIMIT = 80;
const SUMMARY_CODE_UNIT_LIMIT = 160;
const SUMMARY_SEGMENTER = new Intl.Segmenter('en', { granularity: 'grapheme' });

function shortenAddressSummary(value: string): string {
  let prefix = '';
  let characters = 0;
  for (const { segment } of SUMMARY_SEGMENTER.segment(value)) {
    if (characters === SUMMARY_CHARACTER_LIMIT) break;
    if (prefix.length + segment.length > SUMMARY_CODE_UNIT_LIMIT) break;
    prefix += segment;
    characters += 1;
  }
  return `${prefix}… (shortened)`;
}

export function StaticQrGenerator() {
  const [address, setAddress] = useState('');
  const [mode, setMode] = useState<Mode>('static');
  const [format, setFormat] = useState<QrFormat>(DEFAULT_FORMAT);
  const [size, setSize] = useState<QrSize>(DEFAULT_SIZE);
  const [attempt, setAttempt] = useState(0);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [exporting, setExporting] = useState(false);
  const [enlargeOpen, setEnlargeOpen] = useState(false);
  const [enlarge, setEnlarge] = useState<EnlargeState>({ status: 'idle' });
  const [enlargeAttempt, setEnlargeAttempt] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const exportToken = useRef(0);
  const formRef = useRef<HTMLDivElement>(null);
  const downloadButtonRef = useRef<HTMLButtonElement>(null);
  const restoreDownloadFocus = useRef(false);
  const retryButtonRef = useRef<HTMLButtonElement>(null);
  const restoreRetryFocus = useRef(false);
  const enlargeDialogRef = useRef<HTMLDialogElement>(null);
  const enlargeTriggerRef = useRef<HTMLButtonElement>(null);
  const enlargeRetryRef = useRef<HTMLButtonElement>(null);
  const enlargeUrlRef = useRef<string | null>(null);
  const enlargeTitleId = useId();

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const [navigation] = performance.getEntriesByType('navigation');
    if (navigation instanceof PerformanceNavigationTiming && navigation.type === 'back_forward') {
      // Browsers restore form controls on history navigation. Keep the fresh default state so a
      // discarded or completed transfer cannot reappear.
      form.querySelectorAll<HTMLInputElement>('input').forEach(input => {
        if (input.type === 'radio' || input.type === 'checkbox') {
          input.checked = input.defaultChecked;
        } else if (input.type !== 'button' && input.type !== 'submit') {
          input.value = input.defaultValue;
        }
      });
      form.querySelectorAll<HTMLSelectElement>('select').forEach(select => {
        [...select.options].forEach(option => {
          option.selected = option.defaultSelected;
        });
      });
      return;
    }
    const addressInput = form.querySelector<HTMLInputElement>('input[name="destination"]');
    if (addressInput) setAddress(addressInput.value);
    const checkedMode = form.querySelector<HTMLInputElement>('input[name="code-type"]:checked');
    if (checkedMode?.value === 'static' || checkedMode?.value === 'editable') {
      setMode(checkedMode.value);
    }
    const formatSelect = form.querySelector<HTMLSelectElement>('select[name="format"]');
    if (formatSelect && isQrFormat(formatSelect.value)) setFormat(formatSelect.value);
    const sizeSelect = form.querySelector<HTMLSelectElement>('select[name="size"]');
    const existingSize = sizeSelect ? Number(sizeSelect.value) : Number.NaN;
    if (isQrSize(existingSize)) setSize(existingSize);
  }, []);

  const clearPreview = () => setPreview(null);
  const resetQrOptions = () => {
    setFormat(DEFAULT_FORMAT);
    setSize(DEFAULT_SIZE);
  };
  const invalidateExport = () => {
    exportToken.current += 1;
    setExporting(false);
    setExportError(null);
  };
  const cancelPendingExport = () => {
    exportToken.current += 1;
  };

  const { addressHidden, entryError, draftPanel, entryPanel, onAddressChange, onModeChange } =
    useEditableDraft({
      address,
      mode,
      formRef,
      setAddress,
      setMode,
      resetQrOptions,
      clearPreview,
      invalidateExport,
      cancelPendingExport,
    });

  useEffect(() => {
    if (exporting || !restoreDownloadFocus.current) return;
    restoreDownloadFocus.current = false;
    const active = document.activeElement;
    if (!active || active === document.body || active === downloadButtonRef.current) {
      downloadButtonRef.current?.focus();
    }
  }, [exporting]);

  useEffect(() => {
    if (mode !== 'static') {
      setPreview(null);
      return;
    }
    const validation = validateAddress(address);
    if (validation.status !== 'valid') {
      setPreview(null);
      return;
    }
    const key = requestKey(mode, address);
    let active = true;
    setPreview({ key, status: 'rendering' });
    void renderQrSvg(validation.value)
      .then(svg => {
        if (active) setPreview({ key, status: 'ready', value: validation.value, svg });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setPreview({
          key,
          status: error instanceof QrCapacityError ? 'capacity' : 'failed',
        });
      });
    return () => {
      active = false;
    };
  }, [address, mode, attempt]);

  useEffect(
    () => () => {
      exportToken.current += 1;
    },
    [],
  );

  const key = requestKey(mode, address);
  const shownAddress = addressHidden ? '' : address;
  const validation = validateAddress(shownAddress);
  let visible: VisiblePreview;
  if (mode === 'editable') {
    visible = { kind: 'editable' };
  } else if (validation.status === 'empty') {
    visible = { kind: 'empty' };
  } else if (validation.status === 'invalid') {
    visible = { kind: 'invalid', message: validation.message };
  } else if (!preview || preview.key !== key || preview.status === 'rendering') {
    visible = { kind: 'rendering', value: validation.value };
  } else if (preview.status === 'capacity') {
    visible = { kind: 'capacity', value: validation.value };
  } else if (preview.status === 'failed') {
    visible = { kind: 'failed', value: validation.value };
  } else {
    visible = { kind: 'ready', value: preview.value, svg: preview.svg };
  }

  const enlargeSvg = enlargeOpen && visible.kind === 'ready' ? visible.svg : null;
  const enlargeUrl =
    enlarge.status === 'loading' || enlarge.status === 'ready' ? enlarge.url : null;

  useEffect(() => {
    if (!enlargeSvg) {
      setEnlarge(current => (current.status === 'idle' ? current : { status: 'idle' }));
      return;
    }
    let url: string;
    try {
      url = URL.createObjectURL(new Blob([enlargeSvg], { type: 'image/svg+xml' }));
    } catch {
      setEnlarge({ status: 'failed' });
      return;
    }
    enlargeUrlRef.current = url;
    setEnlarge({ status: 'loading', url });
    return () => {
      if (enlargeUrlRef.current === url) enlargeUrlRef.current = null;
      URL.revokeObjectURL(url);
    };
  }, [enlargeSvg, enlargeAttempt]);

  useEffect(() => {
    if (visible.kind !== 'ready') setEnlargeOpen(false);
  }, [visible.kind]);

  useEffect(() => {
    if (enlarge.status === 'failed') {
      enlargeRetryRef.current?.focus();
      return;
    }
    if (enlarge.status !== 'ready') return;
    const dialog = enlargeDialogRef.current;
    if (dialog && !dialog.contains(document.activeElement)) {
      dialog.querySelector<HTMLElement>('[data-dialog-initial-focus]')?.focus();
    }
  }, [enlarge.status]);

  useEffect(() => {
    if (!restoreRetryFocus.current) return;
    if (visible.kind !== 'failed') {
      if (visible.kind !== 'rendering') restoreRetryFocus.current = false;
      return;
    }
    restoreRetryFocus.current = false;
    const active = document.activeElement;
    if (!active || active === document.body) retryButtonRef.current?.focus();
  }, [visible.kind]);

  const handleFormatChange = (next: string) => {
    if (!isQrFormat(next)) return;
    setFormat(next);
    invalidateExport();
  };

  const handleSizeChange = (next: string) => {
    const parsed = Number(next);
    if (!isQrSize(parsed)) return;
    setSize(parsed);
    invalidateExport();
  };

  const retryRender = () => {
    if (mode !== 'static' || visible.kind !== 'failed') return;
    restoreRetryFocus.current = document.activeElement === retryButtonRef.current;
    invalidateExport();
    setPreview({ key, status: 'rendering' });
    setAttempt(value => value + 1);
  };

  const openEnlarge = () => {
    const dialog = enlargeDialogRef.current;
    if (!dialog || visible.kind !== 'ready') return;
    setEnlargeOpen(true);
    if (!dialog.open) dialog.showModal();
    const initialFocus = dialog.querySelector<HTMLElement>('[data-dialog-initial-focus]') ?? dialog;
    initialFocus.focus();
  };

  const handleEnlargeClose = () => {
    setEnlargeOpen(false);
    setEnlarge({ status: 'idle' });
    enlargeTriggerRef.current?.focus();
  };

  const handleEnlargeLoad = (url: string) => {
    setEnlarge(current =>
      current.status === 'loading' && current.url === url ? { status: 'ready', url } : current,
    );
  };

  const failEnlarge = (url: string) => {
    if (enlargeUrlRef.current !== url) return;
    enlargeUrlRef.current = null;
    URL.revokeObjectURL(url);
    setEnlarge({ status: 'failed' });
  };

  const retryEnlarge = () => {
    setEnlarge({ status: 'idle' });
    setEnlargeAttempt(value => value + 1);
  };

  const canExport = mode === 'static' && visible.kind === 'ready';

  const handleDownload = async () => {
    if (mode !== 'static' || visible.kind !== 'ready' || exporting) return;
    restoreDownloadFocus.current = document.activeElement === downloadButtonRef.current;
    const token = ++exportToken.current;
    const svg = visible.svg;
    setExporting(true);
    setExportError(null);
    try {
      const result = await createQrExport(svg, format, size);
      if (token !== exportToken.current) return;
      triggerDownload(result.blob, result.fileName);
      setExporting(false);
    } catch {
      if (token !== exportToken.current) return;
      setExporting(false);
      setExportError(EXPORT_FAILURE_MESSAGE);
    }
  };

  const fieldError =
    mode === 'static' && visible.kind === 'invalid'
      ? visible.message
      : mode === 'static' && visible.kind === 'capacity'
        ? CAPACITY_MESSAGE
        : mode === 'editable'
          ? (entryError ?? undefined)
          : undefined;

  let badge = 'Preview';
  let badgeTone: Tone = 'neutral';
  let placeholderTitle = '';
  let placeholderDescription = '';
  let live = false;
  let previewSvg: string | null = null;

  switch (visible.kind) {
    case 'editable':
      badge = 'Illustrative preview';
      badgeTone = 'info';
      placeholderTitle = 'Editable preview';
      placeholderDescription =
        'Download requires a saved Editable code. This illustrative preview does not generate a code.';
      break;
    case 'empty':
      badge = 'No code yet';
      placeholderTitle = 'Enter a website address';
      placeholderDescription =
        'Use a full http:// or https:// address to generate a QR code preview.';
      break;
    case 'invalid':
      badge = 'No code yet';
      placeholderTitle = 'Check the website address';
      placeholderDescription = 'Fix the address above to generate a QR code preview.';
      break;
    case 'rendering':
      badge = 'Generating';
      badgeTone = 'info';
      placeholderTitle = 'Generating QR code';
      placeholderDescription = 'Preparing the preview in your browser.';
      live = true;
      break;
    case 'ready':
      badge = 'Static QR';
      badgeTone = 'success';
      previewSvg = visible.svg;
      break;
    case 'capacity':
      badge = 'No code yet';
      badgeTone = 'warning';
      placeholderTitle = 'Address is too long';
      placeholderDescription = 'Shorten the address so it fits in a QR code.';
      break;
    case 'failed':
      badge = 'Preview failed';
      badgeTone = 'error';
      placeholderTitle = 'Preview failed';
      placeholderDescription = 'The QR code could not be generated.';
      break;
  }

  const destinationSummary =
    validation.status !== 'valid'
      ? 'Not set'
      : exceedsQrCapacity(validation.value)
        ? mode === 'static'
          ? 'Too long for a QR code'
          : shortenAddressSummary(validation.value)
        : validation.value;

  const downloadNote =
    mode === 'editable'
      ? 'Download requires a saved Editable code. Editable codes need a free account.'
      : visible.kind === 'ready'
        ? 'Test before printing. Scan the downloaded file before you send it to print.'
        : 'Download becomes available when a valid Static preview is ready.';

  const caption = (
    <div className="qr-preview__details">
      <dl className="qr-meta">
        <div>
          <dt>Type</dt>
          <dd>Website</dd>
        </div>
        <div>
          <dt>Mode</dt>
          <dd>{mode === 'editable' ? 'Editable' : 'Static'}</dd>
        </div>
        <div>
          <dt>Destination</dt>
          <dd>{destinationSummary}</dd>
        </div>
        <div>
          <dt>Format</dt>
          <dd>{formatSummary(format, size)}</dd>
        </div>
      </dl>
      {visible.kind === 'ready' && (
        <p className="qr-preview__note">
          Test before printing. Scan the downloaded file before you print it.
        </p>
      )}
    </div>
  );

  return (
    <>
      <Panel
        title="Code details"
        description="Choose how the code behaves, then enter the website address it should open."
        className="generator__form"
      >
        {draftPanel}
        <div className="generator__form-fields" ref={formRef}>
          <RadioGroup
            legend="Code type"
            name="code-type"
            value={mode}
            onChange={onModeChange}
            options={MODE_OPTIONS}
          />
          <TextField
            label="Website address"
            name="destination"
            type="text"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="https://example.com/menu"
            value={shownAddress}
            readOnly={addressHidden}
            onChange={event => onAddressChange(event.target.value)}
            hint="Use a full http:// or https:// address. The address stays in this browser."
            error={fieldError}
          />
          {entryPanel}
          <Select
            label="Download format"
            name="format"
            value={format}
            options={FORMAT_OPTIONS}
            onChange={event => handleFormatChange(event.target.value)}
            hint={
              format === 'svg'
                ? 'SVG scales to any print size.'
                : 'PNG is ready for websites, documents and print.'
            }
          />
          {format === 'png' && (
            <Select
              label="PNG size"
              name="size"
              value={String(size)}
              options={SIZE_OPTIONS}
              onChange={event => handleSizeChange(event.target.value)}
              hint="Exact width and height of the downloaded PNG."
            />
          )}
        </div>
      </Panel>

      <Panel
        title="Live preview"
        description="The final code stays dark on white in every theme."
        className="generator__preview"
      >
        <QRPreview
          badge={badge}
          badgeTone={badgeTone}
          title={placeholderTitle}
          description={placeholderDescription}
          live={live}
          caption={caption}
        >
          {previewSvg ? (
            <div className="qr-preview__code" dangerouslySetInnerHTML={{ __html: previewSvg }} />
          ) : undefined}
        </QRPreview>
        {visible.kind === 'ready' && (
          <>
            <div className="generator__preview-actions">
              <Button
                ref={enlargeTriggerRef}
                type="button"
                variant="secondary"
                onClick={openEnlarge}
              >
                Enlarge preview
              </Button>
            </div>
            <dialog
              ref={enlargeDialogRef}
              className="dialog dialog--qr"
              aria-labelledby={enlargeTitleId}
              onClose={handleEnlargeClose}
              onKeyDown={event => {
                if (enlargeDialogRef.current) trapDialogFocus(event, enlargeDialogRef.current);
              }}
            >
              <div className="dialog__surface">
                <div className="dialog__header">
                  <h2 id={enlargeTitleId} className="dialog__title">
                    Large QR preview
                  </h2>
                  <Button
                    type="button"
                    variant="secondary"
                    data-dialog-initial-focus
                    onClick={() => enlargeDialogRef.current?.close()}
                  >
                    Close
                  </Button>
                </div>
                <div
                  className="dialog__body"
                  role="region"
                  aria-label="Enlarged QR content"
                  tabIndex={0}
                >
                  <p className="dialog__description">Scan or inspect the code at a larger size.</p>
                  {enlargeOpen && enlargeUrl !== null && (
                    <div className="qr-enlarge__code">
                      <img
                        src={enlargeUrl}
                        alt="QR code"
                        onLoad={() => handleEnlargeLoad(enlargeUrl)}
                        onError={() => failEnlarge(enlargeUrl)}
                      />
                    </div>
                  )}
                  {enlargeOpen && enlarge.status === 'failed' && (
                    <Notice tone="error" title="Enlarged preview failed">
                      <p className="generator__failure">
                        Unable to enlarge the QR code. Your original preview and download are still
                        available.
                      </p>
                      <Button
                        ref={enlargeRetryRef}
                        variant="secondary"
                        type="button"
                        className="generator__retry"
                        onClick={retryEnlarge}
                      >
                        Try again
                      </Button>
                    </Notice>
                  )}
                </div>
              </div>
            </dialog>
          </>
        )}
        {visible.kind === 'failed' && (
          <Notice tone="error" title="Preview failed">
            <p className="generator__failure">
              The QR code could not be generated. Your address is still here. Try again.
            </p>
            <Button
              ref={retryButtonRef}
              variant="secondary"
              type="button"
              className="generator__retry"
              onClick={retryRender}
            >
              Try again
            </Button>
          </Notice>
        )}
      </Panel>

      <Panel title="Download" className="generator__action">
        <div className="generator__download">
          <Button
            ref={downloadButtonRef}
            type="button"
            className="button--block"
            disabled={!canExport}
            loading={exporting}
            aria-describedby="download-note"
            onClick={handleDownload}
          >
            <DownloadIcon />
            Download QR
          </Button>
          <p id="download-note" className="generator__note">
            {downloadNote}
          </p>
          {exportError && (
            <Notice tone="error" title="Download failed">
              {exportError} Your address is still here.
            </Notice>
          )}
        </div>
      </Panel>
    </>
  );
}
