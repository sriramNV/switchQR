'use client';

import { useId } from 'react';
import { AlertTriangleIcon } from './icons';

export type RadioOption = {
  value: string;
  label: string;
  description?: string;
};

export type RadioGroupProps = {
  legend: string;
  name: string;
  options: readonly RadioOption[];
  defaultValue?: string;
  disabled?: boolean;
  hint?: string;
  error?: string;
};

export function RadioGroup({
  legend,
  name,
  options,
  defaultValue,
  disabled,
  hint,
  error,
}: RadioGroupProps) {
  const generatedId = useId();
  const hintId = hint ? `${generatedId}-hint` : undefined;
  const errorId = error ? `${generatedId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <fieldset
      className="field radio-group"
      disabled={disabled}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy}
    >
      <legend className="field__label">{legend}</legend>
      <div className="radio-group__options">
        {options.map(option => (
          <label key={option.value} className="radio-option">
            <input
              className="radio-option__control"
              type="radio"
              name={name}
              value={option.value}
              defaultChecked={defaultValue === option.value}
            />
            <span className="radio-option__text">
              <span className="radio-option__label">{option.label}</span>
              {option.description && (
                <span className="radio-option__description">{option.description}</span>
              )}
            </span>
          </label>
        ))}
      </div>
      {hint && (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="field__error" role="alert">
          <AlertTriangleIcon />
          <span>{error}</span>
        </p>
      )}
    </fieldset>
  );
}
