# Comparing durations with a median

Seven writes in the [recorded Discovery trace](../../docs/fixtures/discovery-waterfall.json) have a median duration of 2,197 milliseconds. Subtracting that duration from each observation gives three positive differences, three negative differences and one exact match.

The films use the same input for the previous unsigned rendering and the signed comparison. The new chart uses a shared zero at about 27.45% of the visible scale. Each JSON file contains measured bar endpoints and the displayed values from Chromium.

| Width | Before | After | Recording |
| --- | --- | --- | --- |
| 390 | [Unsigned](prior390.png) | [Signed](current390.png) | [Play](comparison-390.mp4) |
| 1440 | [Unsigned](prior1440.png) | [Signed](current1440.png) | [Play](comparison-1440.mp4) |

The measured revisions are [e06c427](https://github.com/tangle-network/charts/commit/e06c4275a3b019017c10978b30ee8022f141dd96) and [282d78a](https://github.com/tangle-network/charts/commit/282d78a7e1ad7cee170246a61c4afd1c2325daf4). The fixture contains recorded timings. The words above each chart describe this comparison.
