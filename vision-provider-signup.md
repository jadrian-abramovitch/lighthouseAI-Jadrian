# Vision provider signup

These are the signup steps used for the three-provider evaluation. To repeat the comparison, create credentials for all three providers and use the public photos listed in the [README](README.md#sample-photos).

## 1. Google Gemini

1. Open Google AI Studio’s API keys page, sign in with your Google account, and complete any first-time prompts. [Google AI Studio API keys](https://aistudio.google.com/apikey)
2. Copy the key AI Studio created for you, or select **Create API key** and choose or create a project. Save the key as `GEMINI_API_KEY`. [Google’s API key guide](https://ai.google.dev/gemini-api/docs/api-key)
3. Leave paid billing off for the benchmark. The model to test is **Gemini 3.1 Flash-Lite** (`gemini-3.1-flash-lite`). [Model pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.1-flash-lite)

## 2. Groq

1. Open GroqCloud’s API keys page and sign up or sign in. Stay on the Free plan. [GroqCloud API keys](https://console.groq.com/keys)
2. Select **Create API Key**, name it `fieldnote-benchmark`, and copy it as `GROQ_API_KEY`. [Groq quickstart](https://console.groq.com/docs/quickstart)
3. The model to test is **Qwen 3.8 27B** (`qwen/qwen3.8-27b`). [Vision docs](https://console.groq.com/docs/vision) · [Rate limits](https://console.groq.com/docs/rate-limits)

## 3. Cloudflare Workers AI

1. Sign up or sign in to Cloudflare, select your account, and open **Workers AI**. Use the Workers Free plan. [Cloudflare dashboard](https://dash.cloudflare.com/) · [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)
2. In **Use REST API**, select **Create a Workers AI API Token**, review the prefilled account and permissions, then create and copy the token as `CLOUDFLARE_API_TOKEN`. Copy the **Account ID** from the same panel as `CLOUDFLARE_ACCOUNT_ID`. [Cloudflare REST API setup](https://developers.cloudflare.com/workers-ai/get-started/rest-api/)
3. The model to test is **Gemma 4 26B** (`@cf/google/gemma-4-26b-a4b-it`). [Cloudflare model docs](https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/)

## Save the credentials locally

Create a file outside the repo, such as `~/fieldnote-vision.env`, and fill in these four values. Keep the credentials out of Git and chat.

```dotenv
GEMINI_API_KEY=
GROQ_API_KEY=
CLOUDFLARE_ACCOUNT_ID=
CLOUDFLARE_API_TOKEN=
```

For Fieldnote itself, set `CAPTION_PROVIDER=gemini` and add only `GEMINI_API_KEY` to the local `.env`. [Run Fieldnote](README.md#run-locally) · [Read the evaluation](vision-provider-evaluation.md)
