---
name: flow-plan-review
description: Flowからの明示委譲、または利用者による`$flow-plan-review`（Claudeでは`/flow-plan-review`）の明示呼び出し時だけ、完成Planのtask-readinessとproject固有ルールに対するAIまたは人間review sourceを集約し、指定cycleのreview.mdへ保存するローカルハブ。通常のレビュー依頼から暗黙に起動しない。
---

# flow-plan-review

## 責務

指定対象のsourceを収集し、`reviews/plan-final/cycle-{number}/review.md`を作るhub。
採用済み回答がタスクへ反映され、実装へ引き継げることを評価する。詳細HOWの最適性やtest case網羅性を新gateにしない。
writer修正、利用者対話、Flow state、phase移行を扱わない。

## 入力

feature directory、review cycle ID、mode、対象path・revision・digest、出力path、対象projectと対象範囲。
Plan reviewでは入力Designの参照も必須。
差し戻し時のaggregateをFlowから受け取ったら、未処理候補を出した担当reviewerに候補の根拠を渡す。
現在のPlanとDesignで再評価したfindingだけを現cycleで集約する。human modeでは同じ根拠を確認対象にする。
対象planのstatusは`ready`。対象とDesign参照を開始時・集約直前に確認する。

## Source収集と集約

AI modeでは`flow-plan-task-readiness-reviewer、flow-project-rules-reviewer`を直接起動し、同一cycleの固有sourceを作らせる。
汎用観点とproject-rulesの2観点を並列実行する。子agentを起動できなければincomplete/executionとして記録する。
[プロジェクト知識の共通手順](../flow/references/project-knowledge.md)に従い、正本の鮮度を集約前に確認する。
Human modeではFlowが作ったsources/human.mdだけを読む。AI reviewerを起動しない。

review-checkへ必要な全source pathを渡す。欠落sourceのpathも省略しない。
CLIが検証したstatus・sources・source_paths・findings・failure・judgments・project_knowledgeを変更せずaggregateへ使う。
sourceの意味を変えず本文を整理する。同じ指摘の説明はまとめられるが、機械的なfindingを削除しない。
passedの場合は各sourceの候補を照合し、今採用する具体的な理由と見送る場合の影響を
説明できる案だけ、集約reviewの `adoption_candidate_ids` に入れる。該当がなければ空配列。
重複する案は代表IDを選び、追加範囲と提示する理由、合意済みDesignへの影響を本文に記す。
選んだ候補のうち、採用すると合意済みDesignの要件・制約・受け入れ条件・対象範囲が変わるIDを
`design_replan_candidate_ids` に入れる。該当がなければ空配列。
blockedではjudgmentsを利用者へそのまま提示できる本文へ整える。
判断は質問、背景、2〜3選択肢、影響、推奨と理由、回答形式を持つ。
利用者に代わって回答を変更せず、根拠のない条件や数値を追加しない。

## 出力

phase-review-v2、statusは`passed | changes_required | blocked | incomplete`。
cycleごとに新規保存し、過去結果を上書きしない。sourceとaggregateは同じ対象とmodeを保持する。
契約不一致はincomplete/contract、source欠落や実行不能はincomplete/execution。
scope_candidateはstatus判定から除外し、自動修正やhuman切替を要求しない。
最終報告にaggregate path、cycle ID、status、失敗情報を含める。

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
