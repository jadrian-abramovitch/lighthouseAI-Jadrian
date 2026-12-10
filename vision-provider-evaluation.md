# Vision provider evaluation

**This three-photo exercise demonstrated the evaluation framework.** The images were hand-picked to exercise a simple subject, a busy scene and visible text. They are too few and too narrow to represent real uploads or establish a general ranking of caption quality, speed or reliability.

Each provider received the same original image bytes and prompt: “Describe this photo in one or two sentences for someone who cannot see it. Focus on the main subject and visible details.” We checked whether each caption identified the main subject, included useful visible details and introduced anything unsupported. We also recorded latency and API failures. The table reports one successful timing per photo and provider, excludes rate-limit waiting and notes where a retry or configuration change was needed.

| Provider and model | Coffee | Fruit stall | Stop sign | Observations |
| --- | ---: | ---: | ---: | --- |
| Gemini 3.1 Flash-Lite | 10.4 s | 13.3 s | 1.6 s | Described the coffee and sign accurately. Called the covered market “outdoor,” a detail the photo does not establish. |
| Groq Qwen 3.8 27B | 1.4 s | 2.4 s | 1.0 s | Identified the fruit, but invented a second sign. The sign request succeeded after a rate-limit cooldown. |
| Cloudflare Gemma 4 26B | 21.1 s | 20.1 s | 14.1 s | Returned empty captions with a 256-token output allowance. At 1,024 tokens it captioned all three and explicitly read “STOP,” but described the brown cup as white. |

We chose Gemini for the take-home submission because it returned usable captions for all three samples on the first pass and correctly described the stop-sign photo. A representative follow-up would use a larger, varied sample of intended uploads, score captions with provider names hidden, and repeat requests to measure latency and failure rates.
