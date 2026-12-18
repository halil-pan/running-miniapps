# #10 逐公里性能改造证据

原位于 `feature/pace-core` 工作树的忽略目录 `.local/pace-core/`，在该工作树删除前迁入本目录。工作树本身已合并进 `main`（提交 `e215da1`，验证于 `4b9309b`）。

- `performance-before.json` / `performance-after.json`：同一脚本 `simulator-perf.cjs` 在改造前后的模拟器读数。改造后 `finalRows` 为 200（触发行数上限降级），四段输入 `1 → 10 → 100 → 1000` 的 SDK 回执均为 2–3 ms，单次 `setData` 的 `bytes` 约 7.6 KB、`renderMs` 约 20–25 ms。
- `simulator-layout.cjs`、`320-dark.json`、`390-dark.json`、`390-light.json` 及对应 PNG：320 与 390 宽、明暗两种主题下的渲染读数与截图。
- `smoke/`：`home / inputs / invalid / last-row` 四张截图与 `results.json`，记录真实 SDK 输入与页面文本。
- `tests.log`：`node --test tests/` 输出。
- `bench-splits.json`：`splitUnits` 与 `calculate` 的耗时/行数基准输出。
- `package.json`：脚本运行时的临时依赖声明，非交付源码。

以上均为开发者工具模拟器读数，不是真机性能，也不代表微信打包尺寸。
