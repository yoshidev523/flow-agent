---
name: flow-design-review-requirements
description: Flowのreview hubからの明示委譲、または利用者による`$flow-design-review-requirements`（Claudeでは`/flow-design-review-requirements`）の明示呼び出し時だけ、Design成果物を要件・制約・受け入れ条件の観点で評価し、固有のreview sourceを保存する。通常のレビュー依頼から暗黙に起動しない。
---

# flow-design-review-requirements

## 責務

担当観点は目的・要件・制約・受け入れ条件の対応、矛盾、欠落。source IDは`requirements`。
対象を読み取り専用で評価し、`reviews/design/cycle-{number}/sources/requirements.md`だけを作る。
Flow state、利用者対話、対象の修正、他sourceとaggregateを扱わない。

## 入力と評価

review cycle ID、対象path・revision・digest、出力path、feature directory、開始要求・
追加指示・採用済み回答の参照。
対象Designのstatusはready、review_stageはdesign、design参照はnull。
契約不一致や評価不能ならunableとfailureを記録し、本文からstatusを推測しない。

Designが補った振る舞い、対象利用者、制約、受け入れ条件を、開始要求・追加指示・採用済み回答・
適用される必須ルールと照合する。候補となる項目を省くか狭めると、どの要求や既存契約が
成立しなくなるかを確かめる。Designが追加した受け入れ条件も、その条件の出典まで確認する。
成立に不要な未承認の追加が要件や受け入れ条件に入っていれば、縮小・除外を `gate / revise` とする。
提案する価値がある案は、現行範囲から外したうえで別の `scope_candidate` にできる。
旧候補の根拠を渡された場合は、除外後も案を別の提案として評価する。現在も有効な案は
現行Designに対する新しいfindingとして記録する。旧sourceは案の出典として参照する。
要求の解釈によって利用者の成果が変わり、利用可能な根拠で決められない場合は
`gate / human_decision` で差分の判断だけを求める。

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
既存方針が必須制約か、変更可能な選定かを区別し、要求との対応を確認する。
全既存選定の再調査は要求しない。現在scopeの成立を妨げる根拠不足はgate、
成立するが改善余地があるものはscope_candidateへ分ける。
本文の判断IDは根拠欄（evidence）に記載する。
decision_refsには対象成果物のquestions[].idだけを指定し、該当がなければ `[]` とする。
採用済みの利用者回答を自動変更せず、変更が必要ならhuman_decisionとして返す。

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
