---
schema_version: flow/review-source-v2
revision: 1
phase: implement
review_stage: implement
review_cycle_id: implement-cycle-0001
target:
  path: artifacts/implement.md
  revision: 3
  sha256: 2da4868fb92021ec37dc250177dd29d77579631b0460ea825c6b1c6f67d25c58
design: null
code:
  repository: /Users/yoshikihonda/ghq/github.com/yoshidev523/flow-agent
  base_commit: a526f8fa78e1b62440c98c134067248317d6b964
  head_commit: 420f31b8a304ba5513e6529a8604c76892facb4d
  tree_sha256: b4222f8414e99102a2fb4eb9edc559b29c691dea40d895371e9e05bdbb8d1ac8
source_id: project-rules
source_kind: ai
project_knowledge:
  discovery: 変更した16ファイルとPlan・Implement・検証記録を対象に、ルートAGENTS.mdとそこから参照される知識・割り込み・契約の現行正本を探索した。変更対象配下に追加AGENTS.mdはない。
  completeness: complete
  documents:
    - id: DOC-001
      location: /Users/yoshikihonda/ghq/github.com/yoshidev523/flow-agent/AGENTS.md
      scope: repository全体
      status: available
      sha256: df92f40b3236b084e5051f03eaab964d4033140adc492981f2f1c1bd2e582418
      version: null
      reason: 責務境界、知識の正本、Planと検証、配布のルール
    - id: DOC-002
      location: /Users/yoshikihonda/ghq/github.com/yoshidev523/flow-agent/.apm/skills/flow/references/project-knowledge.md
      scope: 知識の適用・育成、共有範囲と鮮度
      status: available
      sha256: 50ec2ef146ff6e64fd3129bfd815b09500481f33032ef9e5c711921d340cb9ac
      version: null
      reason: 実装時点の正本並びに参照と採否手順
    - id: DOC-003
      location: /Users/yoshikihonda/ghq/github.com/yoshidev523/flow-agent/.apm/skills/flow/references/interrupts.md
      scope: 評価・提示・採用済み更新の監査と復帰
      status: available
      sha256: 11656670fc156c0f842ff2b7ed90b1c0879b260eafccae09f66adbcc73d380b2
      version: null
      reason: 単一の状態経路、採否、再実行防止の適用手順
    - id: DOC-004
      location: /Users/yoshikihonda/ghq/github.com/yoshidev523/flow-agent/.apm/skills/flow/references/contracts.md
      scope: 成果物、状態と監査の契約
      status: available
      sha256: 2b8471e7f6e2b68ca8f8891674225296caccb8d974902fa9c76a8c4b2beb1a28
      version: null
      reason: Zodと配布参照の正本、状態・成果物の変更範囲
  checks:
    - id: RULE-001
      document_ids:
        - DOC-001
        - DOC-002
        - DOC-003
      rule: Flowと知識担当・レビュー担当の責務を分離する。
      applicability: T-001とT-002の受付、判断、採否、更新。
      status: compliant
      evidence: Flow SKILL.md 148〜183行で受付・委譲・提示・採否をFlowに置き、flow-project-knowledge/SKILL.md 8〜18行と101〜114行で判断・採用済み範囲の編集を専用agentへ置く。Human modeでもレビューとは別経路。
      requirement: required
      finding_ids: []
    - id: RULE-002
      document_ids:
        - DOC-001
        - DOC-002
      rule: 既存正本を優先し、参照先と適用範囲を明確にする。恒久化の採用範囲は明示する。
      applicability: 入力資料と実装判断からの提案。
      status: compliant
      evidence: flow-project-knowledge/SKILL.md 64〜96行、101〜114行で継続用途、既存正本、保存先と入口、共有可能な根拠、承認時の範囲を照合。文書運用がない場合の提案に既定ファイルの自動作成はない。
      requirement: required
      finding_ids: []
    - id: RULE-003
      document_ids:
        - DOC-001
        - DOC-003
        - DOC-004
      rule: 既存state/journalとCLIで保存・提示・採否を一意に記録する。
      applicability: 新しい知識確認の起点と再開。
      status: compliant
      evidence: 共通割り込みの受付と結果の登録を確認。初回flow.started、後続interaction.received、完了前の既存成果物・判断イベントを使う。Zod、既存transition、イベント形式に変更がなく、中継用成果物の追加もない。
      requirement: required
      finding_ids: []
    - id: RULE-004
      document_ids:
        - DOC-001
        - DOC-004
      rule: 変更をPlanの範囲に限定し、実装と検証をImplementへ記録する。
      applicability: 固定したbaseからheadまでの実装差分とV-001〜V-006。
      status: compliant
      evidence: 差分16ファイルの全件をPlanのT-001〜T-003と照合。Implement r3に全タスク、V-001〜V-006、commit/snapshotを記録しCLIで参照検証。テスト出力の122件成功も照合。
      requirement: required
      finding_ids: []
    - id: RULE-005
      document_ids:
        - DOC-001
        - DOC-004
      rule: 配布用CLIと共通参照文書は正本から生成し、CodexとClaudeへの配置を確認する。
      applicability: 5.0.0移行と同梱物。
      status: compliant
      evidence: apm run check-flow-distを独立再実行し、一時consumerのCodex用とClaude用のCLIおよび知識参照が正本と一致することをcmpで確認。両consumerと両同梱CLIの表示は5.0.0。
      requirement: required
      finding_ids: []
    - id: RULE-006
      document_ids:
        - DOC-001
      rule: APMの操作や検証commandを追加した場合はapm.ymlとAGENTS.mdを同時に更新する。
      applicability: 検証手順の変更有無。
      status: not_applicable
      evidence: 採用済みPlanにある既存APMコマンドを再利用。APM操作や検証コマンドは追加していない。
      requirement: required
      finding_ids: []
status: passed
findings: []
failure: null
created_at: "2026-12-04T15:02:50.580Z"
---
# プロジェクト規約レビュー

## 評価結果

pass。実装commitの対象差分が確定Planと一致し、Flowの責務分離、文書の正本、監査・採否経路を維持している。ビルド由来の配布物の一致を再確認した。既存122件は検証時のテスト出力を確認し、配置は残された一時consumerでCodex・Claude両方の実物を照合した。

## 指摘

現在の実装scopeを妨げるプロジェクト規約上の指摘なし。

## 失敗情報

なし。

## プロジェクト知識

| 確認項目 | 結果 | 根拠 |
| --- | --- | --- |
| RULE-001 | compliant | Flow SKILL.md 148〜183行で受付・委譲・提示・採否をFlowに置き、flow-project-knowledge/SKILL.md 8〜18行と101〜114行で判断・採用済み範囲の編集を専用agentへ置く。Human modeでもレビューとは別経路。 |
| RULE-002 | compliant | flow-project-knowledge/SKILL.md 64〜96行、101〜114行で継続用途、既存正本、保存先と入口、共有可能な根拠、承認時の範囲を照合。文書運用がない場合の提案に既定ファイルの自動作成はない。 |
| RULE-003 | compliant | 共通割り込みの受付と結果の登録を確認。初回flow.started、後続interaction.received、完了前の既存成果物・判断イベントを使う。Zod、既存transition、イベント形式に変更がなく、中継用成果物の追加もない。 |
| RULE-004 | compliant | 差分16ファイルの全件をPlanのT-001〜T-003と照合。Implement r3に全タスク、V-001〜V-006、commit/snapshotを記録しCLIで参照検証。テスト出力の122件成功も照合。 |
| RULE-005 | compliant | apm run check-flow-distを独立再実行し、一時consumerのCodex用とClaude用のCLIおよび知識参照が正本と一致することをcmpで確認。両consumerと両同梱CLIの表示は5.0.0。 |
| RULE-006 | not_applicable | 採用済みPlanにある既存APMコマンドを再利用。APM操作や検証コマンドは追加していない。 |

## 知識の更新候補

本差分中のプロジェクト規約・正本手順の更新で説明を同期済み。別途候補なし。
