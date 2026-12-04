---
schema_version: flow/phase-artifact-v2
artifact: plan
revision: 2
status: ready
producer: flow-plan
invocation_id: inv-plan-002
operation: revise
updated_at: "2026-12-04T14:48:45+00:00"
inputs:
  - path: artifacts/design.md
    revision: 2
    sha256: 89f0dab6416d1309c304e8fa60a529450afdbefadbb494da905ac92f88866cbc
  - path: feedback/plan/feedback-0001.md
    revision: 1
    sha256: 296e021970130181460682fd164e2efacccd0a4de145e8e246c870d3056583cb
questions: []
feedback_results:
  - id: F-001
    result: applied
    location: T-001の受付・保存手順、V-001のS6
tasks:
  - id: T-001
    files:
      - .apm/skills/flow/SKILL.md
      - .apm/skills/flow/references/project-knowledge.md
      - .apm/skills/flow/references/interrupts.md
    dependencies: []
    completion: 初回・追加資料と工程/全体完了前の確認を既存知識割り込みへ接続し、イベント保存前の共有確認、通常回答・承認根拠との区別、再開・重複を扱う。
    verification: V-001で確認
    verification_ids:
      - V-001
  - id: T-002
    files:
      - .apm/skills/flow-project-knowledge/SKILL.md
    dependencies:
      - T-001
    completion: 情報単位の継続利用判定と、正本・運用・共有範囲に応じた保存先と次回参照方法を定義する。
    verification: V-001で確認
    verification_ids:
      - V-001
  - id: T-003
    files:
      - AGENTS.md
      - README.md
      - apm.yml
      - package.json
      - package-lock.json
      - src/cli.ts
      - .apm/skills/flow/SKILL.md
      - .apm/skills/flow/references/contracts.md
      - .apm/skills/flow/scripts/flowctl.js
      - .apm/skills/flow-artifact-sync/scripts/flowctl.js
      - .apm/skills/flow-artifact-sync/references/contracts.md
      - .apm/skills/flow-artifact-sync/references/interrupts.md
      - .apm/skills/flow-artifact-sync/references/project-knowledge.md
    dependencies:
      - T-001
      - T-002
    completion: バージョンと説明を5.0.0に揃え、正本から再生成したCodex・Claude向け配布と既存動作の整合を確認する。
    verification: V-002、V-003、V-004、V-005、V-006で確認
    verification_ids:
      - V-002
      - V-003
      - V-004
      - V-005
      - V-006
verification_plan:
  - id: V-001
    command: 手順照合（本PlanのS1〜S7をFlow本体・共通手順・知識スキルから順にたどる）
    required: true
  - id: V-002
    command: apm run build-flow
    required: true
  - id: V-003
    command: apm run check-flow-dist
    required: true
  - id: V-004
    command: apm run test-flow
    required: true
  - id: V-005
    command: apm run verify-flow-deployment
    required: true
  - id: V-006
    command: node .apm/skills/flow/scripts/flowctl.js --version && node .apm/skills/flow-artifact-sync/scripts/flowctl.js --version
    required: true
handoff_checks:
  - id: scope
    status: ok
    reason: 入力と確定方針の文書化候補、運用未整備時の提案、配布版整合。
  - id: files
    status: ok
    reason: 正本と自動生成・同期先を明記。
  - id: responsibilities
    status: ok
    reason: Flowの起点・提示・採否、専用agentの判断・採用済み更新。
  - id: interfaces
    status: ok
    reason: 既存イベントと割り込み、採否を利用。
  - id: errors
    status: ok
    reason: 未取得、共有条件不明および再共有できない後続入力の保存前処理、更新・再開時を定義。
  - id: dependencies
    status: ok
    reason: 現行CLIとコネクタ、APM配置検証を使用。
  - id: completion
    status: ok
    reason: 受付時と完了前の確認、提示、承認後の反映、配布の一致。
  - id: verification
    status: ok
    reason: シナリオの手順照合と既存自動検証。
project_knowledge:
  discovery: 変更範囲に適用するルートのAGENTS.mdと、その参照先の現行の製品手順を確認した。配下の追加AGENTS.mdは見つからなかった。
  completeness: complete
  documents:
    - id: DOC-001
      location: /Users/yoshikihonda/ghq/github.com/yoshidev523/flow-agent/AGENTS.md
      scope: リポジトリ全体
      status: available
      sha256: bb77ffafe6d83807042789a1f7eb9bb2b60d2f5ab2ccd1594d9c3385d325702f
      version: null
      reason: 現行の開発規約
    - id: DOC-002
      location: /Users/yoshikihonda/ghq/github.com/yoshidev523/flow-agent/.apm/skills/flow/references/project-knowledge.md
      scope: Flowの知識判断と更新
      status: available
      sha256: 5d75fee9cef80637db88dff115a1a2e9abb200f77cf95021219dd4c35baa7563
      version: null
      reason: 変更前の製品手順
  checks:
    - id: RULE-001
      document_ids:
        - DOC-001
        - DOC-002
      rule: Flowと専用agentを分離し、既存の成果物、監査、承認、正本を使う。
      requirement: required
      applicability: T-001・T-002
      status: compliant
      evidence: 既存割り込みと承認後の更新経路を利用する。
      finding_ids: []
    - id: RULE-002
      document_ids:
        - DOC-001
      rule: 配布物を正本から生成し、CodexとClaudeへの配置を検証する。
      requirement: required
      applicability: T-003
      status: compliant
      evidence: V-002〜V-006に範囲を定めた。
      finding_ids: []
---
# 成果物

## 目的

Flow 5.0.0で、次回以降も使える知識やルールの候補を資料と実装方針から拾い、実行中に文書化を提案する。

## 要件サマリ

開始時と追加受付時に入力資料を確認し、工程・全体の完了前に現行成果物と実装差分から確定した方針を照合する。情報単位で再利用性を判断する。共有条件と既存の文書運用を確認し、運用なしなら具体的な保存先と次回の参照経路を提案する。採用された範囲は既存の更新経路で反映する。

## 実装スコープ

Flow本体、割り込みとプロジェクト知識の参照文書、専用知識スキル、製品の説明・バージョンと同梱物を対象とする。既存の永続形式、CLIの動作、phase gate、成果物の種類を維持する。

## 既存コンテキスト

FlowのSKILL.mdが起動と進行、参照文書が共通手順、flow-project-knowledgeが知識判断と採用済み文書更新を担う。内部イベント、結果と採否の保存は現行CLIが検証する。ビルドは正本の参照文書とCLIを独立同期スキルにも配布する。

## 確認事項

実装に必要な未回答事項はない。

## 実行サマリ

T-001で確認の起点と順序、T-002で候補判定と提案の内容、T-003で5.0.0への更新と検証を行う。

## 変更ファイル

T-001はFlow本体と配下の参照文書、T-002は知識専用スキルを更新する。T-003でAGENTS.mdとREADMEの製品概要、APM/npmメタデータ、CLIと契約表題を更新し、配布先CLI・参照文書を既存ビルドで同期する。全パスはfront matterに列挙した。

## タスク分解

- T-001。入力受付と工程・全体の完了前の確認を接続する。
- T-002。候補判定と次回の参照方法を定義する。
- T-003。5.0.0の正本と配布物を揃えて検証する。

## 詳細手順

### T-001 受付・完了前の接続

- init後、初回writerの前に、受領した資料の参照をflow.startedと関連付けてproject_knowledge割り込みへ渡す。再開時は保存済みの起点と現行参照を照合する。後続資料は、保存前の共有確認を経た回答または自発的feedbackのinteraction.receivedを元eventとし、既存のfeedbackに紐づく知識確認へまとめて重複受付を避ける。
- 工程成果物が揃った区切りと、実装レビュー通過後かつレポート・PR処理前の区切りで、現行成果物、採用済み判断、Implementでは固定した最終差分を確認する。人間feedbackや候補欄が空でも確認する。未確認または変更のある根拠に対し、成果物や現行reviewのartifact.updated、確定したdecision.madeなど、当該証拠が保存された既存eventを使って委譲する。
- 再開では既存の元event集合・根拠の版と提示済み結果を照合する。同じ範囲と根拠は使い回し、変更・未確認の範囲だけを再評価する。進行中invocationと未消費feedbackを既存順序で保存・処理し、結果・提示を保存して復帰する。
- 最初の要求の保存前と、後続の通常回答・自発的feedbackをinteraction.receivedへ書く前に、閲覧権限とチャット・永続履歴・提案先それぞれへの共有条件を照合する。後続本文に制限付き資料が直接混在していても、再共有できない本文・資格情報・参照はイベントのtextとそこから生成されるaudit.mdへ渡さない。資料情報は許可された参照・共有可能な要約、または内容を伏せた未確認の記録として扱う。機密情報の取り扱いを知識担当の返却の記録・提示前にも確認する。
- 通常の回答・採否・承認を既存手順で扱う際は、本人の回答として検証できる共有可能な原文を根拠にする。制限付き資料と区別して回答原文を記録でき、その意味と承認範囲が単独で成立する場合はその回答で進める。知識確認用の要約や保留の記録を回答・承認原文に代用しない。必要な回答・承認の範囲を安全に記録できない場合は該当する判断を保留し、既存の質問・採否経路で共有可能な回答を受け付ける。
- 現行参照、対象範囲、根拠を専用agentに渡し、提案・不要・確認不能の理由を既存形式で記録して提示する。任意提案の採否待ちのみで進行を止めず、明示された採用範囲だけ更新へ接続する。

### T-002 判定と提案

- 情報単位で、次の担当者の判断や実装・検証を変えるか、根拠と適用範囲が確認できるかを判定する。構成図、用語集、連携仕様、確定した依存方向・責務・API契約・検証方針を候補にする。タスク固有の目的・受け入れ条件・暫定条件は当該タスクで使う。再利用性を理由に必須ルールと認定しない。
- 既存の文書運用があれば正本またはそこへの導線への最小差分を提案し、アクセス条件を満たす外部正本の参照を優先する。文書運用なしの場合は確認範囲、具体的な候補の保存先、適用範囲のAGENTS.mdまたは既存入口からの次回の参照方法を出す。運用の有無が不明または既存正本が参照不能なら、その状態を明示する。
- 既存提案のlocationとchangeへ、保存先、具体的な差分、将来の用途、入口からの参照方法を収める。保存先と入口の両方を変更する提案では、両方の変更箇所を採用範囲へ含める。採否未定では文書・ディレクトリを自動で作らない。

### T-003 配布版

- APM・npmの版、CLIのhelpとversion、Flow本体・契約・プロジェクト向け概要を5.0.0へ更新する。CLIと共通参照文書は既存ビルドで生成する。既存契約識別子は維持する。
- AGENTS.mdの製品説明とREADMEで、入力と完了時の起点、運用なしの提案、採否待ちと明示承認の運用を揃える。検証スクリプトは既存のものを使う。
- D-101（Design D-001と既存実装）。入力・完了前の起点は既存event・割り込みで扱う。前提は実体と許可された参照を確認できること。既存契約では根拠を扱えないと判明したら停止して検討する。
- D-102（Design D-002）。既存正本を優先し、文書運用なしの場合は候補の保存先と導線を示す。共有条件と適用範囲が確認できなければその箇所を保留する。
- D-103（Design D-003）。5.0.0は配布版であり、既存永続形式を維持する。既存CLIの互換検証が根拠で、移行が必要と判明したら作業を停止する。

## テスト・検証計画

V-001では以下の入力、起点、判定、提示・保存、復帰を読み合わせし、各結果をImplementに記録する。

- S1。初回に構成図または用語集を渡す。追加feedbackなしで知識確認を行い、正本または導線の追加を提案する。
- S2。チケットに今回の受け入れ条件、継続利用できる連携仕様と機密本文が混在する。根拠のある仕様だけ候補化し、提示・監査は共有可能な内容に限る。
- S3。候補欄にない依存規則が固定済みの差分にある。人間feedbackがなくても全体完了前に確認する。
- S4。外部正本あり、文書運用なし、文書運用の有無が不明の各場合で、参照優先、具体的な保存先と次回の導線、未確認の表示を確認する。
- S5。採否未定で保留したまま復帰し、採用時だけ明示範囲を更新する。
- S6。初回資料に加え、後続の通常回答と自発的feedbackの本文に再共有不可の資料本文・資格情報・参照が直接混在する場合をたどる。interaction.receivedと生成されるaudit.md、その他の提示・記録に制限付き内容が残らず、許可された資料参照・要約または内容を伏せた記録で知識確認できることを確認する。共有可能で独立した回答・承認原文は既存経路で扱い、必要な原文が得られない場合は関連する回答・採否だけを保留し、要約や伏せ字を承認根拠にしない。
- S7。同一資料・同一成果物版で再開しても同じ提案を重ねず、新しい資料や変更した差分を再確認する。既存の処理待ちがある場合の順序も確認する。

V-002で再生成後、V-003〜V-006を実行する。V-005では一時consumerのCodex・Claude配置とAPMコンパイルを確認する。V-006で両CLIの表示が flowctl 5.0.0 となることを確認する。

## リスクと停止条件

共有範囲不明の任意資料は該当部分を伏せて保留する。既存の承認や契約を超える必要があれば停止する。適用した正本が変わり復帰時の検証を通らない場合は現行参照を照合し、既存の再評価・再計画に従う。

## 実装引き継ぎチェック

対象、ファイル、責務、契約、例外、依存、完了条件、検証をfront matterと本文へ記録した。

## Feedback反映

F-001をT-001とS6へ反映した。後続の共有条件をイベント保存より前に照合し、知識確認用の共有可能な記録と、通常回答・採否・承認に使う原文の根拠を区別した。

## プロジェクト知識

ルートAGENTS.mdを現行の開発規約として適用した。変更対象の知識手順は現行製品の挙動を確認するために参照した。開発規約の責務分離・永続契約・配布検証をT-001〜T-003へ適用した。

## 知識の更新候補

今回の製品変更に伴うAGENTS.mdの製品概要と同梱手順の同期をT-003に含めた。追加の開発規約化は不要。

## 変更履歴

### revision 1

- 日時: 2026-12-04T14:43:44+00:00
- 操作: create
- 変更内容: Flow 5.0.0の実装計画を作成
- 背景・理由: Designの要件をスキル・配布変更と検証へ展開
- 変更箇所: 実装スコープ、タスク分解、詳細手順、テスト・検証計画
- 参照: artifacts/design.md
- 状態変更: 初版 → ready

### revision 2

- 日時: 2026-12-04T14:48:45+00:00
- 操作: revise
- 変更内容: 後続資料の保存前に共有条件を確認する
- 背景・理由: F-001の共有制限と回答原文の区別を具体化
- 変更箇所: 詳細手順、テスト・検証計画、Feedback反映
- 参照: artifacts/design.md、feedback/plan/feedback-0001.md
- 状態変更: ready → ready
