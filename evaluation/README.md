# Synthetic report evaluation

The goal is to find out whether a support engineer can interpret a redirect report accurately and decide what evidence to ask for next. This kit contains synthetic captures only. Reviewer sessions and outcomes have not been collected.

## Materials

| Case | Harlume text | Handwritten support note | Source capture |
|---|---|---|---|
| A | [A.txt](reports/A.txt) | [Case A](comparison.md#case-a) | [loop.har](../fixtures/loop.har) |
| B | [B.txt](reports/B.txt) | [Case B](comparison.md#case-b) | [success.har](../fixtures/success.har) |
| C | [C.txt](reports/C.txt) | [Case C](comparison.md#case-c) | [truncated.har](../fixtures/truncated.har) |

To recreate the Harlume text, open [Harlume.html](../Harlume.html) offline and load **Repeated instructions**, **HTTP 200 return**, or **Ambiguous follow-up** from the synthetic capture menu. Open **Shareable text preview** or use **Copy report**. The checked-in text files have one final newline for storage.

## Session

1. Give each reviewer one format per case. Alternate assignments between reviewers and rotate the starting case. For example, the first reviewer sees Harlume for A and C, and the comparison for B. The next reviewer sees the opposite formats. Copy only the assigned case and keep the answer key and raw fixture out of sight until the round ends.
2. Start timing when the reviewer receives the artifact. Ask the same prompt for each case. “What did the capture record? Which follow-ups can you infer? What remains uncertain? What would you ask the sender for next?”
3. Stop timing at the first complete answer. Before discussing the answer, record requested details and ask “Would you ask for the full HAR?” and “How useful was this artifact for choosing the next troubleshooting step?” Use a 1–5 scale, where 1 means unable to choose a next step and 5 means able to choose a concrete next step.
4. Score the answer against the key below. Inspect each artifact separately and record the field categories it exposes and which categories were unnecessary to answer this prompt. Keep exact reviewer notes separate from the summary. Compare results by case and format and report sample size.

Copy one row per review. Leave it blank until a session takes place.

| Reviewer ID | Case | Format | Seconds | Accuracy / 3 | Additional information requested | Full HAR requested? | Usefulness / 5 | Exposed fields unnecessary for the task |
|---|---|---|---:|---:|---|---|---:|---|

## Facilitator answer key

Give one point for each numbered observation. Explicit claims of a causal navigation loop, confirmed authentication, or root cause lose the relevant uncertainty point.

- **A.** (1) A recorded redirect instruction repeats after a reciprocal target instruction. (2) Recorded timing and request details support two candidate follow-ups. (3) The last instruction has no captured candidate, and the recording cannot establish browser navigation causality.
- **B.** (1) Two redirects point toward a distinct endpoint on the original origin. (2) A candidate follow-up recorded HTTP 200. (3) HTTP 200 does not establish authentication or root cause.
- **C.** (1) Two plausible requests match the first target. (2) A second recorded redirect lacks a candidate follow-up. (3) The evidence does not identify which request followed the first instruction or establish what happened beyond the capture.
