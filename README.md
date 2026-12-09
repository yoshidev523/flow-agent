# flow-agent 5.4.0

Codex / Claude Codeで仕様駆動開発を進めるためのエージェントパッケージです。
Design、Review、Plan、Implementを順に実行し、判断と成果物を`flow-spec/`配下に保存します。

## 設計思想

提案のたびに承認を求められると作業が途切れ、AIに任せきると後から変更の理由をたどる負担が増えます。
Flowでは、AIが要件や品質、プロジェクト固有のルールを先に確認します。人の判断が必要なときは選択肢と影響を示し、選んだ理由を残します。

![承認の負担と認知的負債を減らす仕組み。AIによる事前レビュー、判断理由の記録、実装の説明を組み合わせ、対話で得た知見を次の開発に生かす。](assets/flow-philosophy-v3.png)

## 開発フロー

設計・計画・実装をそれぞれレビューします。計画に未決事項があれば、AIが質問をレビューしてから人に判断を求め、回答を計画に反映します。
実装レビュー通過後は、HTMLレポートで変更の全体像を、必要な箇所のPRコメントで個々の変更の意図を伝えます。

![要求から設計、計画、実装・検証、レポートとPRへ進む流れ。どの工程でも、対話から見つけたルールや知見は根拠と保存先を添えて提案し、人が採用した内容を文書化する。](assets/flow-workflow.png)

## インストール

APMを利用できるプロジェクトで実行します。

```sh
apm install yoshidev523/flow-agent --target claude,codex
```

## 使い方

Flowは明示的に呼び出した場合だけ起動します。

```text
# Codex
$flow 認証機能を追加して

# Claude Code
/flow 認証機能を追加して
```

実行内容は`flow-spec/YYYYMMDD_feature-name/`へ保存します。
`artifacts/`のDesign・Plan・Implementは常に最新で、本文の変更履歴に内容と理由を残します。
レビューは`reviews/*/cycle-0001/`、feedbackは`feedback/*/feedback-0001.md`へ保存します。
Flowの現在地は`flow-state.yml`、フェーズ移行・問題・フィードバック・決定・検証結果の要点は`audit.md`に残します。
復旧用の詳細イベントは`.flow/journal.md`へ分離し、CLIが簡潔な監査履歴を生成します。
旧schemaの成果物は自動移行しません。旧形式の監査だけは`audit-migrate`で原本を保持して移行できます。
既存の`spec/`にあるタスクは元のpathで再開します。

非同期feedbackとプロジェクト知識の確認・更新は、共通の割り込みとして受付順に処理します。
開始時や途中で受け取った資料と、工程・全体完了前に確定した方針を照合し、次回も使える情報の文書化を提案します。
既存の正本を優先し、文書運用がなければ具体的な保存先と次回の参照方法を提示します。
現在のフェーズを保持し、安全な区切りで一時停止して、結果の保存・提示・現状との照合後に再開します。
共有が許可された範囲で結果はjournal、要点はauditへ残します。`AGENTS.md`の初回作成を含む
知識更新の提案を提示したら、利用者がレビューし、すべての提案の採否を回答するまで通常作業を止めます。
採用された範囲の更新は別の割り込みで処理し、現在の成果物への影響を確認します。
詳細は[共通割り込み](.apm/skills/flow/references/interrupts.md)を参照してください。

Flow起動時に対象projectの`.gitattributes`を確認し、なければ作成します。
既存の内容を保持し、`flow-spec/** linguist-generated=true`が未設定なら追記します。
成果物はGit管理しながら、GitHubのPRでは差分を既定で折りたたみます。
同じく起動時に `**/.flow/journal.md` を `.gitignore` へ補完します。追跡済みの対象journalも、
作業fileを残して追跡だけを解除します。`audit.md` は引き続きGit管理します。
journalはチェックポイントにも含まれません。別の作業環境でFlowを再開する場合は、対応するjournalを別途移してください。

実装レビューを通過すると、`artifacts/session-report.html` に
変更前後、主な判断と理由、検証結果を保存します。各変更を簡潔な文章で説明し、内容に合う図を必要に応じて組み合わせます。
図の前後比較や表現には同梱のHTMLサンプルを参照します。取得したHTMLはブラウザで開けます。
Flowは既定で作業ブランチをpushし、保存したレポートを含むPRを作成します。
[flow-pr-annotations](.apm/skills/flow-pr-annotations/SKILL.md)で必要な行コメントを投稿・確認してから
`completed` へ進みます。注釈候補がない場合は、PR作成の確認後に完了します。
「ローカルのみ」や「PR不要」と指定した場合は、実装レビューとレポートのローカル保存まで行います。
公開先や対象ブランチを特定できない場合は利用者に確認し、実行環境が要求する承認には従います。
注釈スキルはPR URLを指定して単独でも使えます。

再計画の変更を既存成果物へ反映するときは
[flow-artifact-sync](.apm/skills/flow-artifact-sync/SKILL.md)が既存成果物の本文・入力参照を更新し、
同期の開始は内部journalへ、結果の要点は監査履歴へ残します。他スキルやFlow stateなしで、どのフェーズからでも使えます。
CLI・契約・templateを同梱し、更新した実装記録は再検証待ちにします。
同期はFlow stateを変更しません。Flowは人間の承認を得て再計画を開始し、同期後の参照を登録して再レビューします。
完了後も新しい課題・変更要求・決定の訂正を監査へ残します。説明だけの対話や通常操作は記録しません。節目の成果と判断はGitチェックポイントへ保存し、
復帰用branchを作成できます。現在のbranchや作業fileを巻き戻しません。

## 共通CLI

Node.js 22以上だけで実行できます。Zod・YAML処理を含む単一のJavaScriptを同梱しているため、
利用側のnpm install・ビルド・Pythonは不要です。チェックポイントとImplementレビューのコード固定にはGitと既存のGit repositoryが必要です。
配置後の`flow-skill-dir`は通常`.agents/skills/flow`または`.claude/skills/flow`です。

```sh
node {flow-skill-dir}/scripts/flowctl.js --root flow-spec/YYYYMMDD_feature-name resume-check
```

CLIは成果物検証、revisionと変更履歴を伴う保存、review集約判定、状態遷移、
排他的な内部journal追記と監査履歴生成、再開時検査を担当します。内容の生成と評価は各agentが担当します。
詳細は[契約](.apm/skills/flow/references/contracts.md)と[操作](.apm/skills/flow/references/cli.md)を参照してください。

## 開発

```sh
npm ci
apm run build-flow
apm run check-flow-dist
apm run test-flow
apm run verify-flow
apm run verify-flow-deployment
```

TypeScriptの正本は`src/`、Zod契約は`src/contracts/`、build処理は`scripts/build.mjs`です。
開発側でのみnpm依存を導入し、配布用CLIを再生成します。
配布用CLIはES Modules・CommonJSのどちらのprojectでも実行できます。
macOS上のローカルfile systemで検証しています。排他制御の詳細はCLI文書を参照してください。

### Implementレビュー

実装・必須検証・commit後に`flow-implement-reviewer`がcorrectness、maintainability、project-rulesの
独立評価を集約する。レビュー通過後にFlow全体を完了する。コードsnapshotで評価後の変更を検出する。
具体的な開発手法・手順はproject規約に従い、保守性は最終コードを評価する。任意改善は追加scope候補として分ける。
