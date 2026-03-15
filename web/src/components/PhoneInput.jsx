import React, { useState } from "react";

export default function PhoneInput({ value, onChange, label, error }) {
  const [internalError, setInternalError] = useState("");

  const handleInput = (e) => {
    const val = e.currentTarget.value;
    const cleaned = val.replace(/[^+\d\s()-]/g, "");
    onChange(cleaned);

    const digitsOnly = cleaned.replace(/[^\d]/g, "");
    if (digitsOnly.length > 0 && digitsOnly.length < 10) {
      setInternalError("Phone number must be at least 10 digits");
    } else {
      setInternalError("");
    }
  };

  return (
    <s-text-field
      label={label || "Phone Number"}
      value={value}
      onInput={handleInput}
      error={error || internalError || undefined}
    />
  );
}
