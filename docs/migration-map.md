# 迁移索引

| 原仓 | 原 main | 原树哈希 | 新应用路径 | 原始导入提交 |
| --- | --- | --- | --- | --- |
| `halil-pan/running-of-the-day` | `20255bcb869aee1c23d774644b12c60a3b1e6aa0` | `5a0731b929984a0967cf4456e3053dd68e380c5d` | `apps/running-of-the-day` | `9f2ebdb52ee80b6ad5996a7010497fa800f7bf83` |
| `halil-pan/marathon-calcutor-miniapp` | `98f905f74be7b84b9d677d1b219e3a28fece06fd` | `95082269ead599ac14aafb46b75e4fe582d38003` | `apps/marathon-pace` | `467aa07a1a1c788df7a2e8729b5978e3607e5c15` |

两个导入均未 squash，原 main 提交是新 main 的祖先，导入时子树与原 tree ID 相同。使用 `git log -- apps/<name>` 查看导入以后，或 `git log <原 main> -- <原路径>` 查看导入以前。源仓当时没有发布标签；后续分别用 `rotd/`、`pace/` 命名空间。未合入和本地历史仅从核准范围迁移，不向新仓镜像所有私有引用。

## 事项定位

旧仓 Issue 编号不等于新仓 Issue 编号，尤其是 ROTD #19、#20、草稿 PR #8 和配速 #28。功能迁移没有重启已取消的 COROS 项目，也不顺带重做已开发页面。私有迁移备份需保留原文、讨论、原作者、时间、附件与 diff；Git 合并不包含 GitHub 评论或审查。审核授权、订阅和跨仓跳转不能假设可迁移。除非新位置可搜索、可恢复及切换条件核对完毕，保留旧仓。

### 已建立的新位置

| 原事项 | 新位置 |
| --- | --- |
| ROTD #19（已取消） | [原议题](https://github.com/halil-pan/running-of-the-day/issues/19)；不重开 |
| ROTD #20（开放） | [新 Issue #1](https://github.com/halil-pan/running-miniapps/issues/1)，原有四张画板同时保有离线副本 |
| 配速 #28（开放） | [新 Issue #2](https://github.com/halil-pan/running-miniapps/issues/2)，原始七组画板标题保留于附件索引 |
| ROTD 草稿 PR #8 | [草稿 PR #3](https://github.com/halil-pan/running-miniapps/pull/3)，迁移时未合并。后续收拢工作树时已将 FIT 可行性研究纳入本地 main，保留原提交 |

不要把旧编号换成当前仓中的相同数字。原生转移虽有跳转，不作为切换后唯一定位方式。原始归档与附件可从私有备份恢复。

## 历史资料定位

2026-12-18 整理前的文档快照编号为 `2026-12-18-d1bab04`。本机私有归档在用户文档目录的 `Project-Archives/running-miniapps/<快照编号>/` 下。按原路径查找 `snapshot/`，移出清单见 `removed.txt`，校验清单见 `SHA256SUMS`。快照只覆盖当时 Git 跟踪的文档，原始讨论及附件仍按迁移备份管理。

未持有本机副本时，可从包含该提交的克隆按原路径只读查询，例如 `git show d1bab04:docs/archive/README.md`。旧原型、旧迁移报告和阶段性验收结果仅用于溯源。当前验收标准见[验证范围](verification.md)。
