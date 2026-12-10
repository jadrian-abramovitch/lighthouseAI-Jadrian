interface Props {
  provider: string;
  providerConfigured?: boolean;
}

export function ProviderStatus({ provider, providerConfigured }: Props) {
  return (
    <>
      {providerConfigured === false && (
        <div className="setup-warning" role="alert">
          <strong>Gemini API key needed</strong>
          <p>
            Open the project’s <code>.env</code> file, set{" "}
            <code>CAPTION_PROVIDER=gemini</code> and{" "}
            <code>GEMINI_API_KEY=your-key</code>, then restart Fieldnote. Copy{" "}
            <code>.env.example</code> to create the file if needed.
          </p>
        </div>
      )}

      {provider === "demo" && providerConfigured !== false && (
        <p className="demo-note">
          Demo mode uses image dimensions as a sample description.
        </p>
      )}

      {provider === "gemini" && (
        <p className="demo-note">
          Submitted photos are sent to Google Gemini for description.
        </p>
      )}
    </>
  );
}
