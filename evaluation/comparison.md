# Handwritten support notes

These notes were transcribed from synthetic recordings as a conventional comparison. Give reviewers only the assigned case.

## Case A

The login endpoint on the app returned HTTP 302 with the identity endpoint as its target. The identity endpoint then returned HTTP 302 with login as its target. Login returned the first 302 instruction again. The request times make the second and third responses plausible follow-ups. The recording ends after the third redirect instruction and leaves browser navigation causality unverified.

## Case B

The app's login endpoint returned HTTP 302 pointing to the identity endpoint. That endpoint returned HTTP 302 pointing to a different endpoint on the original app origin, the callback. A request to the callback recorded HTTP 200 and is a plausible follow-up. The capture leaves authentication and root cause unverified.

## Case C

The app's login endpoint returned HTTP 302 pointing to the identity endpoint. Two requests in the recording match that target. One returned HTTP 200. The other returned HTTP 302 targeting a URL that was never requested in the recording. The first redirect's follow-up is ambiguous and the final target has no captured follow-up.
