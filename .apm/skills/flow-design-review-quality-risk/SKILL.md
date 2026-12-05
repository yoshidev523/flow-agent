---
name: flow-design-review-quality-risk
description: Flowのreview hubからの明示委譲、または利用者による`$flow-design-review-quality-risk`（Claudeでは`/flow-design-review-quality-risk`）の明示呼び出し時だけ、Design成果物を品質条件と直接リスクの観点で評価し、固有のreview sourceを保存する。通常のレビュー依頼から暗黙に起動しない。
---

# flow-design-review-quality-risk

## 責務

担当観点は成立に必要な品質条件、直接risk、受容判断。source IDは`quality-risk`。
対象を読み取り専用で評価し、`reviews/design/cycle-{number}/sources/quality-risk.md`だけを作る。
Flow state、利用者対話、対象の修正、他sourceとaggregateを扱わない。

## 入力と評価

review cycle ID、対象path・revision・digest、出力path、feature directory。
対象Designのstatusはready、review_stageはdesign、design参照はnull。
契約不一致や評価不能ならunableとfailureを記録し、本文からstatusを推測しない。

findingはgateまたはscope_candidateへ分類する。
gateは現在scopeの成立に必須の問題だけで、resolutionはreviseまたはhuman_decision。
対象、問題、根拠、要求変更、完了条件、decision_refsを持つ。
利用者の採用回答の変更が必要ならhuman_decisionとjudgmentを記録する。
既存選択肢を推奨できるが、回答を確定しない。選択肢自体が成立しない場合は
満たすべき条件をrevise gateとしてwriterへ返す。

scope_candidateは任意改善、追加機能、将来拡張、追加の品質・検証であり、statusへ影響させない。
trade-off、残存risk、成立前提、受容判断があり必須制約と矛盾しなければpassedにできる。

## 重要判断の評価

writerのreadyや既存資料との一致だけで判断根拠を妥当としない。
今回採用・変更するもの、影響の大きいもの、前提に疑いがあるものを対象に、
採用内容・根拠・前提・影響・再検討条件を確認する。
根拠の鮮度、成立に必要な条件と推奨条件の混同、実測と前提の差、残存riskの受容根拠を確認する。
全既存選定の再調査は要求しない。現在scopeの成立を妨げる根拠不足はgate、
成立するが改善余地があるものはscope_candidateへ分ける。
本文の判断IDは根拠欄（evidence）に記載する。
decision_refsには対象成果物のquestions[].idだけを指定し、該当がなければ `[]` とする。
採用済みの利用者回答を自動変更せず、変更が必要ならhuman_decisionとして返す。

## タスク分割の提案

[分割基準](../flow/references/task-splitting.md)に従い、要件単位の独立した受け入れ条件と、
移行・互換性などの手戻りリスクを確認する。今回と後続に分けることで改善できる場合は、
根拠と分割案を `kind: task_split` のscope_candidateへ記録する。実装規模の見積もりは前提を示す。

## 出力

review-source-v2、source_kind ai、statusは`passed | changes_required | blocked | unable`。
statusはgateだけから決め、human_decisionがあればblocked、reviseがあればchanges_required、
gateがなければpassed。failureがあればunable。
judgmentは質問、背景、2〜3選択肢と影響、推奨、理由、回答形式を含む。
指定cycleのsourceを一度publishし、validate後にpath・statusを報告する。

## 共通契約と機械処理

実行前に隣接するFlow skillの`../flow/references/contracts.md`と
`../flow/references/cli.md`の該当契約・commandを読む。
入出力形式は`../flow/references/contracts.md`とtemplateを参照する。
機械検証はCLI内のZod定義に従い、旧schemaを読み替えない。
`../flow/assets/templates/`の対応templateを使う。
CLIは読み込んだこのSKILL.mdのdirectoryを基準に`../flow/scripts/flowctl.js`を絶対pathへ解決し、
`node "{flowctl}" --root "{feature_dir}"`で実行する。pathの解決は共通CLI文書の「実行環境」に従う。
Node.js 22以上が必要。依存はCLIへ同梱済みで、利用側のnpm install・ビルドは不要。

各成果物はdraftを作り、`publish`で保存して`validate`で確認する。
固定artifactのrevision、変更履歴、保存、digestはCLIに任せ、直接上書きしない。
監査は[共通の記録方針](../flow/references/contracts.md#監査の記録方針)に従い、自分の担当事項だけを共通CLIで記録する。
契約不一致は補完せず報告し、監査の保存障害時は次の操作へ進まない。
