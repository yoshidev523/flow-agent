---
schema_version: flow/review-source-v2
revision: 1
phase: design
review_stage: design
review_cycle_id: design-cycle-0001
target:
  path: artifacts/design.md
  revision: 1
  sha256: 0b1e24db3fc10f35ff1e8327b51c84cb73b3f1b391106e8b35a84478e7ddd7df
design: null
source_id: project-rules
source_kind: ai
project_knowledge:
  discovery: 対象の正本スキル、共通文書、同期配布物、CLI正本・配布物の範囲に適用するルートAGENTS.md、そこから指定されたプロジェクト知識・共通割り込み・契約の文書を確認した。対象階層に追加のAGENTS.mdは見つからなかった。
  completeness: complete
  documents:
    - id: DOC-1
      location: /Users/yoshikihonda/ghq/github.com/yoshidev523/flow-agent/AGENTS.md
      scope: repository全体
      status: available
      sha256: bb77ffafe6d83807042789a1f7eb9bb2b60d2f5ab2ccd1594d9c3385d325702f
      version: null
      reason: 責務境界、プロジェクト知識、配布・検証規約
    - id: DOC-2
      location: /Users/yoshikihonda/ghq/github.com/yoshidev523/flow-agent/.apm/skills/flow/references/project-knowledge.md
      scope: プロジェクト知識
      status: available
      sha256: 5d75fee9cef80637db88dff115a1a2e9abb200f77cf95021219dd4c35baa7563
      version: null
      reason: 正本、委譲、採用、再利用、通知
    - id: DOC-3
      location: /Users/yoshikihonda/ghq/github.com/yoshidev523/flow-agent/.apm/skills/flow/references/interrupts.md
      scope: 知識割り込み
      status: available
      sha256: eaf5da96a1520668494c00382d7241b3f3b3b772068ca3547f2a37299f1fa222
      version: null
      reason: 提案の採否と進行、既存state/journalの利用
    - id: DOC-4
      location: /Users/yoshikihonda/ghq/github.com/yoshidev523/flow-agent/.apm/skills/flow/references/contracts.md
      scope: 成果物と監査の契約
      status: available
      sha256: 614c90843620389cf0e5f55f436adafe25fa4fdcf64941e198d4bec433ecb0f1
      version: null
      reason: 既存成果物のproject_knowledgeと監査の責任
  checks:
    - id: RULE-1
      document_ids:
        - DOC-1
        - DOC-2
      rule: 責務を分離し、専用agentが更新判断と採用済み更新を扱う
      requirement: required
      applicability: 対象のFlowスキルと配布版の設計
      status: compliant
      evidence: 制約と要件6は専用agentの判断・更新と、Flowの委譲・提示・採否・進行を分ける。
      finding_ids: []
    - id: RULE-2
      document_ids:
        - DOC-1
        - DOC-2
      rule: プロジェクトの正本と導線を優先し、複製台帳を作らない
      requirement: required
      applicability: 対象のFlowスキルと配布版の設計
      status: compliant
      evidence: 要件4・5と制約は既存正本の優先、外部への参照、未整備の場合の提案を明記する。保存先の提案は、適用先が確認不能な場合を未整備とみなす根拠にはならない。
      finding_ids: []
    - id: RULE-3
      document_ids:
        - DOC-1
        - DOC-2
        - DOC-3
      rule: 任意提案はreview gateにせず、採用済み範囲だけ反映する
      requirement: required
      applicability: 対象のFlowスキルと配布版の設計
      status: compliant
      evidence: 要件4・6、制約、受け入れ条件は根拠のある提案、承認前の非作成、採否待ちの進行と、追加gateの回避を確認できる形で規定する。
      finding_ids: []
    - id: RULE-4
      document_ids:
        - DOC-1
        - DOC-3
        - DOC-4
      rule: 既存の割り込み、生成物、監査の契約を継続する
      requirement: required
      applicability: 対象のFlowスキルと配布版の設計
      status: compliant
      evidence: 制約・決定事項D-003とPlanへの引き継ぎは既存state、event参照、割り込み・監査を再利用し、追加の中継成果物を要求しない。
      finding_ids: []
    - id: RULE-5
      document_ids:
        - DOC-1
      rule: 対象配布物と正本の整合、Codex・Claudeでの配置を検証する
      requirement: required
      applicability: 対象のFlowスキルと配布版の設計
      status: compliant
      evidence: スコープ・受け入れ条件は配布版、パッケージ、CLIを5.0.0で揃え、既存検証を実行する。コマンド、対象パス、実測結果は後続のPlanとImplementで確認する。
      finding_ids: []
status: passed
findings: []
failure: null
created_at: "2026-12-04T14:34:51Z"
---
# プロジェクト規約レビュー

## 評価結果

Design revision 1 は対象範囲に適用される必須ルールを満たす。合格は要件・制約・受け入れ条件に対する判定であり、後続の実装・配布検証の結果は未評価。

## 指摘

なし。

## 失敗情報

なし。

## プロジェクト知識

| 確認ID | 出典ID | 適用ルール | 結果と根拠 |
| --- | --- | --- | --- |
| RULE-1 | DOC-1、DOC-2 | 責務を分離し、専用agentが更新判断と採用済み更新を扱う | 適合。制約と要件6は専用agentの判断・更新と、Flowの委譲・提示・採否・進行を分ける。 |
| RULE-2 | DOC-1、DOC-2 | プロジェクトの正本と導線を優先し、複製台帳を作らない | 適合。要件4・5と制約は既存正本の優先、外部への参照、未整備の場合の提案を明記する。保存先の提案は、適用先が確認不能な場合を未整備とみなす根拠にはならない。 |
| RULE-3 | DOC-1、DOC-2、DOC-3 | 任意提案はreview gateにせず、採用済み範囲だけ反映する | 適合。要件4・6、制約、受け入れ条件は根拠のある提案、承認前の非作成、採否待ちの進行と、追加gateの回避を確認できる形で規定する。 |
| RULE-4 | DOC-1、DOC-3、DOC-4 | 既存の割り込み、生成物、監査の契約を継続する | 適合。制約・決定事項D-003とPlanへの引き継ぎは既存state、event参照、割り込み・監査を再利用し、追加の中継成果物を要求しない。 |
| RULE-5 | DOC-1 | 対象配布物と正本の整合、Codex・Claudeでの配置を検証する | 適合。スコープ・受け入れ条件は配布版、パッケージ、CLIを5.0.0で揃え、既存検証を実行する。コマンド、対象パス、実測結果は後続のPlanとImplementで確認する。 |

## 知識の更新候補

この観点で追加提案はない。
