# Flow 5.4.0 契約

## 正本

repositoryの`src/contracts/`に置くZod定義が機械契約の正本。
成果物と監査の入出力形式はこの文書とtemplateで参照する。CLIはZodを内蔵する。
契約の変更時はZod定義・この文書・templateを同時に更新する。
field間の整合性・状態遷移・file参照の検査は別のguardで実施する。
project_knowledgeと明示された追加field以外を必須とし、nullable fieldはnullを明記する。未知field、重複YAML key、旧schema、
別名status、並行する承認状態を拒否する。日時はtimezone付きISO 8601。
pathはfeature directoryからの相対pathで、絶対path、親directory参照、外へのsymlinkを拒否する。
project_knowledgeのlocationは正本文書の絶対pathまたはURIとし、成果物参照のpathとは区別する。
SHA-256は保存完了後の全バイトから計算する。成果物自身のdigestを自身へ埋め込まない。

## 型と必須フィールド

次の表はfront matterとFlow stateの入力項目を列挙する。省略可と明記したfield以外は必須で、省略や暗黙の補完はしない。
`text`は空でない文字列、`boolean`はtrue/false、`integer`は安全に表現できる整数、
`timestamp`はtimezone付きISO 8601文字列、`sha256`は小文字16進64桁。
`T[]`は型Tの配列で、空配列は明記する。`T|null`は値がない場合にnullを明記する。
`json-object`は文字列keyとJSON値を持つobject。名前付きobjectは未知fieldを拒否する。
`reference`などの型名は同じ表の契約を指す。表中のschema_versionは文字列の固定値。

| 契約 | 必須フィールド（field:型。区切りはセミコロン） |
| --- | --- |
| reference | path:text; revision:integer>=1; sha256:sha256 |
| option | id:text; text:text; impact:text |
| question | id:text; question:text; required:boolean; status:open/resolved; options:option[2..3]; recommendation:text; reason:text; assumptions:text[]; answer:text\|null |
| feedback-result | id:text; result:applied/unresolved; location:text |
| task | id:text; files:text[1..]; dependencies:text[]; completion:text; verification:text; verification_ids:text[1..]（重複不可） |
| verification-plan | id:text; command:text; required:boolean |
| handoff-check | id:scope/files/responsibilities/interfaces/errors/dependencies/completion/verification; status:ok/not_applicable/pending; reason:text |
| task-progress | id:text; status:pending/in_progress/blocked/completed; evidence:text |
| verification | id:text; command:text; status:passed/failed/not_run; required:boolean; reason:text |
| failure | kind:execution/contract; reason:text |
| judgment | id:text; question:text; background:text; options:option[2..3]; recommendation:text; reason:text; answer_format:text |
| finding/gate | id:text; classification:gate; resolution:revise/human_decision; decision_refs:text[]; target:text; problem:text; evidence:text; instruction:text; completion:text; judgment:judgment\|null |
| finding/scope_candidate | id:text; classification:scope_candidate; decision_refs:text[]; proposal:text; evidence:text; impact:text; recommendation:text; kind:task_split（Design・Plan finalのみ、任意） |
| interrupt-proposal | id:text; location:text; change:text; reason:text; disposition:pending/adopt/exclude; response_event_id:text\|null |
| interrupt-result | summary:text; effect:continue/revise/replan/block; reason:text; feedback:reference\|null; target_phase:design/plan\|null; knowledge_update:needed/not_needed/updated/unknown/not_applicable; document_sync:needed/not_needed/updated/unknown/not_applicable; knowledge:project-knowledge\|null; proposals:interrupt-proposal[]; unresolved:text[]; evidence:text[] |
| interrupt-basis | phase:text; state:text; artifacts:artifact参照map; reviews:review参照map |
| interrupt | id:text; kind:async_feedback/project_knowledge/task_split; operation:feedback/assess/update/writeback; origin_event_ids:text[1..]; reason:text; parent_id:text\|null; proposal_id:text\|null; status:queued/running/result_ready/completed; basis:interrupt-basis\|null; result:interrupt-result\|null; presentation:text\|null; outcome:continue/revise/replan/block\|null; task_split:task-split-writeback（kind task_splitだけに必須） |
| task-split-writeback | review_cycle_id:text; candidate_ids:text[1..]; destination:text; tasks:{id:text,content:text}[1..]; saved:{task_id:text,reference:text}[] |
| phase-artifact | schema_version:flow/phase-artifact-v2; artifact:design/plan; revision:integer>=1; status:needs_input/ready; producer:text; invocation_id:text; operation:create/revise/respond; updated_at:timestamp; inputs:reference[]; questions:question[]; feedback_results:feedback-result[]; tasks:task[]; verification_plan:verification-plan[]; handoff_checks:handoff-check[]; project_knowledge:project-knowledge（省略可） |
| implement-artifact | schema_version:flow/implement-artifact-v2; artifact:implement; revision:integer>=1; status:in_progress/blocked/completed; producer:flow-implement/flow-artifact-sync; invocation_id:text; operation:execute; updated_at:timestamp; plan:reference; code:code-snapshot（省略可）; feedback:reference（省略可）; feedback_results:feedback-result[]（省略可）; tasks:task-progress[]; verifications:verification[]; blocker:text\|null; commit:小文字16進40〜64桁\|null; project_knowledge:project-knowledge（省略可） |
| review-source | phase:design/plan/implement; review_stage:design/decision/final/implement; review_cycle_id:cycle ID; target:reference; design:reference\|null; code:code-snapshot（Implement以外は省略、Implementは正常評価時必須）; findings:finding[]; failure:failure\|null; schema_version:flow/review-source-v2; revision:1; source_id:text; source_kind:ai/human; status:passed/changes_required/blocked/unable; created_at:timestamp; project_knowledge:project-knowledge（省略可） |
| phase-review | phase:design/plan/implement; review_stage:design/decision/final/implement; review_cycle_id:cycle ID; target:reference; design:reference\|null; code:code-snapshot（Implement以外は省略、Implementは正常評価時必須）; findings:finding[]; failure:failure\|null; schema_version:flow/phase-review-v2; revision:1; mode:ai/human; status:passed/changes_required/blocked/incomplete; sources:reference[]; judgments:judgment[]; adoption_candidate_ids:text[]（Design・Plan finalのpassedのみ、新規publish時必須）; design_replan_candidate_ids:text[]（Plan finalのpassedのみ、新規publish時必須）; created_at:timestamp; source_paths:text[]（重複不可）; project_knowledge:project-knowledge（省略可） |
| feedback-item | id:text; kind:change/answer; target:text; instruction:text; evidence:text; completion:text |
| phase-feedback | schema_version:flow/phase-feedback-v2; revision:1; phase:design/plan/implement; target:reference; operation:revise/respond; created_at:timestamp; items:feedback-item[1..] |
| counter | automatic_revision:0/1; execution_retry:0/1; human_retry:0/1 |
| active-review | stage:design/plan_decision/plan_final/implement; review_cycle_id:text; mode:ai/human; target:reference; design:reference\|null; path:text; scope_acknowledged:boolean; human_source:reference\|null |
| invocation | invocation_id:text; component:text; operation:text; inputs:reference[] |
| waiting | kind:writer_question/human_review/review_decision/scope_candidate/implement_blocker/replan; target:reference; question_ids:text[1..]; prompt_event_id:text |
| flow-state | schema_version:flow/flow-state-v2; feature_id:text; run_id:text; state_revision:integer>=1; phase:design/design_review/plan/plan_decision_review/plan_review/implement/implement_review/completed/replanning; state:running/waiting_for_input/blocked/completed; artifacts:artifact参照map; reviews:review参照map; review_mode:mode map; counters:counter map; cycle_counters:cycle map; active_review:active-review\|null; active_invocation:invocation\|null; waiting:waiting\|null; blocker:text\|null; last_transition_event_id:text; updated_at:timestamp; pending_operation:create/revise/respond/execute/null; pending_feedback:reference\|null; replan:replan\|null（省略可）; interrupts:interrupt[]（省略可） |
| audit-event | event_id:E-に続く6桁以上の数字; event_key:text; event_type:イベント一覧の名前; run_id:text; invocation_id:text\|null; occurred_at:timestamp; recorded_at:timestamp; actor:text; caused_by:text[]; data:イベント別object |
| audit-log | schema_version:flow/audit-log-v1; feature_id:text; created_at:timestamp |
| audit-view | schema_version:flow/audit-log-v2; feature_id:text; created_at:timestamp |
| replan | target_phase:design/plan; scope:text; reason:text; prompt_event_id:text; response_event_id:text\|null; checkpoint_event_id:text; approved:boolean; previous_phase:text; before:artifact参照map |
| checkpoint | checkpoint_id:text; tag:text; commit:SHA; parent:SHA; paths:text[]; artifacts:reference[]; audit_event_id:text; decision_event_ids:text[] |
| checkpoint-request | request_id:text; checkpoint_id:kebab-case; reason:text; paths:text[]; decision_event_ids:text[] |
| checkpoint-recover | request_id:text; create_missing_tag:boolean |
| checkpoint-restore | request_id:text; checkpoint_id:text; branch:text |

flow-stateのmapは次の固定keyをすべて持ち、未知keyを拒否する。

- artifacts: design、plan、implement。それぞれreferenceまたはnull。
- reviews: design、plan_decision、plan_final、implement。それぞれreferenceまたはnull。
- review_mode: design、plan、implement。それぞれaiまたはhuman。
- counters: design、plan_decision、plan_final、implement。それぞれcounter。
- cycle_counters: design、plan_decision、plan_final、implement。それぞれ0以上のinteger。

finding[]はgateとscope_candidateを混在できるが、decision reviewはgateだけ。
cycle IDの形式は`{design|plan-decision|plan-final|implement}-cycle-{4桁以上の数字}`。
質問・選択肢・task・verification・handoff・feedback・finding・judgmentのIDの一意性、
statusと内容の整合性、参照の鮮度、保存pathは各契約の説明とCLIのguardで検証する。
本文の必須見出しは対応templateに従う。固定artifactの変更履歴sectionはdraft時に空にする。

## 配置と所有

```text
flow-spec/YYYYMMDD_feature-name/
├── flow-state.yml
├── audit.md
├── .flow/journal.md
├── inputs/request.md
├── artifacts/{design,plan,implement}.md
├── feedback/{design,plan,implement}/feedback-0001.md
└── reviews/{design,plan-decision,plan-final,implement}/cycle-0001/
    ├── review.md
    └── sources/{source-id}.md
```

state、feedback、human sourceのownerはFlow。
明示的な同期中はflow-artifact-syncがDesign・Plan・Implementと同期用feedbackのownerになる。
他ownerと同時実行せず、同期はstate・reviewを更新しない。
Design/Planは対応writer、implementはexecutor、観点sourceは担当reviewer、aggregateはhub。
CLIはownerの代わりに決まった形式で保存するだけで、内容を生成・評価しない。
監査の物理writerは共通CLIだけ。各componentは自分が扱った問題・重要判断・feedback対応・検証結果の要点だけを記録する。
`.flowctl.lock`は排他制御用であり成果物ではない。draft/requestは一時directoryまたはstdinを使う。

## phase-artifact-v2

Design/Planは固定path、status needs_input/ready、正のrevision、producer、invocation_id、operation、
updated_at、inputs、questions、feedback_results、tasks、verification_plan、handoff_checksを保持する。
Designのproducerはflow-design、Planはflow-plan。明示的な同期ではどちらもflow-artifact-syncを使える。
同期ownerは既存成果物だけを更新し、他ownerのactive invocation中にはpublishしない。Designのtasksは空。
`needs_input` と `ready` はwriterの成果物の状態。状態はfront matterの `status` にだけ記録し、
本文やfront matterに独立した承認欄（Pending、Approvedなど）を設けない。
Flowが利用者対話、reviewとphase移行を管理する。

questionsはid、question、required、status open/resolved、2〜3 options、recommendation、reason、
assumptions、answerを持つ。optionはid/text/impact。openのanswerはnull、resolvedは空でない文字列。
needs_inputは未回答の必須質問が1件以上、readyは未回答の必須質問とunresolved feedbackがない。
任意質問は重要判断の代わりに使わない。readyのPlanは1件以上のtaskを必要とする。

taskはid/files/dependencies/completion/verification/verification_ids。
Planはverification_planにid/command/requiredを保持し、taskからIDで参照する。
readyはhandoff_checksのscope/files/responsibilities/interfaces/errors/dependencies/completion/verificationが
okまたは理由付きnot_applicableであることを必要とする。Designはこれらを空にする。依存先IDの存在と循環を検証する。
feedback_resultsはid/result applied|unresolved/location。入力feedback全itemの処理結果を保持する。
PlanにDesignを渡す場合はinputsへpath/revision/digestを記録する。
単独Planの直接要求ではDesign参照を省略できるが、Flow内のPlan reviewにはDesignが必須。

### 変更履歴

本文末尾の`## 変更履歴`はpublisherが管理する。draftの同sectionは空にする。
更新ごとにrevision、日時、操作、変更内容、背景・理由、変更箇所、参照、状態変更を追加する。
過去履歴は保持し、訂正を新revisionへ記録する。読み取りや検証だけではrevisionを増やさない。
過去本文の完全復元は目的としない。

## implement-artifact-v2

status in_progress/blocked/completed、revision、producer flow-implementまたはflow-artifact-sync、invocation_id、operation execute、
updated_at、plan参照、tasks、verifications、blocker、commitを持つ。
task進捗はid/status pending|in_progress|blocked|completed/evidence。
verificationはid/command/status passed|failed|not_run/required/reason。
blockedはblocker必須。他statusのblockerはnull。
blocked記録は不正なPlanを修復せず、呼出側が指定した参照と停止理由を保存できる。
開始・再開・完了には、指定されたpath・revision・SHA-256に一致する `flow/phase-artifact-v2` の
`artifact: plan`、`status: ready` が必要。Flow内では、現行Planの最終reviewがpassedとなり、
Flowがimplementへの移行と起動を行う。
completedは全Plan taskがcompleted、Planに指定した検証結果がすべてあり、必須検証がpassed、commit SHAが記録済み。
検証commandとrequiredはPlanの値から変更できない。
commitが実際に対象変更を含むことと検証結果の真実性はexecutorが確認し、証拠を監査へ記録する。
通常executorは新しいphase implement/operation reviseのfeedbackが現在のcompletedを参照する時だけ再開できる。
同じfeedbackの再送でcompletedを再開できない。Plan参照とcode baselineを維持し、feedback_resultsで全itemを追跡する。
completedでは全item appliedが必須。上流変更はblockedで呼出側へ返す。
同期ownerは既存completedも更新できる。
同期のpublishではstatus blocked、commit null、全tasks pending、全verifications not_runを必須とし、
code/feedback/feedback_resultsも削除し、旧完了証拠を新Planへ流用しない。変更前の証拠は変更履歴・監査へ残す。
in_progress/blockedの進捗変更もrevisionと変更履歴を更新する。
同期はFlow stateを変更しない。旧revisionを参照するstate・reviewはstaleとして再利用しない。

## review-source-v2 / phase-review-v2

sourceはrevision 1、phase、review_stage design|decision|final|implement、review_cycle_id、target、design、
source_id、source_kind ai|human、status、findings、failure、created_atを保持する。
Design/Implementはdesign:null。Planは入力Design参照が必須。
cycle IDはdesign-cycle-0001、plan-decision-cycle-0001、plan-final-cycle-0001、implement-cycle-0001。
cycle番号はstageごとに増やし、再試行・mode変更でも再利用しない。

AIの必要sourceはDesignがrequirements・quality-risk・project-rules、decisionがdecision-quality・project-rules、
finalがtask-readiness・project-rules、Implementがcorrectness・maintainability・project-rules。
Humanはhuman 1件だけ。同cycleで混在させない。

findingはgate/scope_candidate。
gateはid/classification/resolution revise|human_decision/decision_refs/target/problem/evidence/instruction/completion/judgment。
human_decisionにはjudgment必須、それ以外はnull。
scope_candidateはid/classification/decision_refs/proposal/evidence/impact/recommendation。
Design・Plan finalのpassedでは、hubが今回の採否を確認する候補を集約reviewの
`adoption_candidate_ids` に記録する。IDは集約findings内のscope_candidateを参照し、重複を許さない。
候補の根拠はsourceから参照し、今採用する理由と見送った場合の影響を集約本文で説明する。
選定は利用者の採用判断を表さない。Plan finalの `design_replan_candidate_ids` は、
選定済みIDのうち、採用するとDesignの範囲や契約が変わるIDの重複なしの一覧とする。
この一覧に含まれる候補を通常のadoptで採用せず、承認付きDesign再計画へ進む。
新規publishではDesign・Plan finalのpassedに `adoption_candidate_ids` を、Plan finalのpassedには
`design_replan_candidate_ids` も必須とする。該当がなければ空配列。保存済みaggregateでは省略を許容する。
gateとscope_candidateのdecision_refsには、レビュー対象成果物のfront matterにあるquestions[].idだけを指定する。
該当する質問がなければ `[]` とする。Implementは質問を持たないため常に `[]` とする。
本文の判断IDを指摘で参照するときは根拠欄（evidence）に記載する。
この規則はAIと人間の両方のsourceに適用する。
judgmentはid/question/background/options/recommendation/reason/answer_format。
現在scopeの成立に必須な問題だけをgateとし、追加scopeはstatusから除外する。
decision reviewではscope_candidateを生成しない。
Design・Plan finalで後続作業への分割を提案するscope_candidateには `kind: task_split` を設定する。

sourceのstatusはfailureありならunable、human_decision gateありならblocked、revise gateありなら
changes_required、gateなしならpassed。failureはkind execution|contract/reason。

aggregateはphase/review_stage/review_cycle_id/target/design/findings/failureをsourceと共有し、
schema_version、revision、mode、status、sources参照、source_paths、judgments、created_atを持つ。
source_idとsource_kindはaggregateへ持ち込まない。
source_pathsには欠落・不正sourceも含めた必要path全部を保持し、sourcesには検証済みsourceだけを保持する。
review-checkがstatus、参照、findings、failure、judgments、project_knowledgeを算出する。
sourceのfinding IDとjudgment IDはsource-id:IDへ名前空間化する。
契約不一致/欠落/unableがあればincomplete、その後blocked、changes_required、passedの順。
複数sourceで契約不一致と実行障害が混在する場合はcontractを優先する。sourceの読込順で分類を変えない。
本文の重複説明を整理できるが機械的なfindingsと結論は削除・変更しない。
各cycleのsourceとaggregateは一度だけpublishし、上書きしない。

## プロジェクト知識の適用記録

phase-artifact、implement-artifact、review-source、phase-reviewは追加field project_knowledgeを持てる。
既存v2では省略可能で、省略を適合と読み替えない。新規・改訂writer/executorは記録し、
project-rules sourceはfailureなしなら必須。他のAI sourceは保持せず、human sourceは保持できる。

| field | 型・内容 |
| --- | --- |
| project-knowledge | discovery:text; completeness:complete/partial; documents:knowledge-document[]; checks:knowledge-check[] |
| knowledge-document | id:text; location:絶対pathまたはURI; scope:text; status:available/unavailable; sha256:SHA-256/null; version:text/null; reason:text |
| knowledge-check | id:text; document_ids:text[1..]; rule:text; requirement:required/recommended/context/assumption/exception; applicability:text; status:compliant/non_compliant/not_applicable/unverifiable; evidence:text; finding_ids:text[] |

IDはdocuments/checksごとに一意。document_ids/finding_idsは重複不可で存在する参照だけを使う。
availableはdigest必須、unavailableはnull。未取得文書でcompliantとしない。
writer/executorのfinding_idsは空。reviewの必須項目のnon_compliant/unverifiableはgateまたはfailureが必要。
reviewのpartialはfailure必須。aggregateはsourceの記録を保持し、finding_idsをsource-id:IDへ名前空間化する。
CLIはsource保存・集約・passed利用時にローカル文書のdigestを再照合する。外部文書は呼出側が
connectorで現在版を照合する。正本・通知・非同期feedback・知識更新のHOWは
[project-knowledge.md](project-knowledge.md)に従う。新しいphase境界契約は追加しない。

## phase-feedback-v2

revision 1、phase design|plan、target参照、operation revise|respond、created_at、itemsを保持する。
itemはid/kind change|answer/target/instruction/evidence/completion。
reviseはchangeだけ、respondはanswerだけ。回答itemのtargetは提示済み質問ID。
review主体やsource固有のmetadataはwriterへ渡さず、対応関係はauditへ記録する。
feedbackは発行後不変。古いtargetへ再適用しない。
inputsは今回の操作へ渡された入力だけを保持し、過去feedbackの参照は変更履歴と監査へ残す。
feedbackにはstatusを設けず、監査の状態欄もnullにする。

## flow-state-v2

phaseはdesign/design_review/plan/plan_decision_review/plan_review/implement/implement_review/completed/replanning。
stateはrunning/waiting_for_input/blocked/completed。
completed phase/stateは同時に成立し、実行・review・回答待ちがない。
Planの質問はdecision review通過後に提示するためplanにwaiting_for_inputを置かない。
waiting_for_inputはwaiting必須、blockedはblocker必須。

artifactsとreviewsは現在の参照を持つ。review_modeはdesign/planでai|human。
countersはdesign/plan_decision/plan_final/implementごとのautomatic_revision/execution_retry/human_retryを0/1で持つ。
cycle_countersはstageごとの発行数。counterをcycle/revision更新でリセットしない。
active_reviewはstage/review_cycle_id/mode/target/design/path/scope_acknowledged/human_source。
scope_acknowledgedはadvanceで回答対象の候補が処理済みかを確認するために使う。
Flow内のhuman hubは、人間回答を記録してhuman sourceを登録した後だけ起動する。
active_invocationはinvocation_id/component/operation/inputs。
waitingはkind/target/question_ids/prompt_event_id。
pending_operationとpending_feedbackは次writerへ許可した操作とfeedback。
next_actionは保存せず、検証済みphase/stateから導く。

### 遷移条件

| 操作 | 条件 | 結果 |
| --- | --- | --- |
| start_review design | Design ready | design_review、新cycle |
| advance design_review | 同一対象のpassed、hubが選定した候補の処理済み | plan/create |
| start_review plan_decision | Plan needs_input、Design参照一致 | plan_decision_review |
| wait review_decision | decision passedまたはreview blocked | 提示済み質問への回答待ち |
| answer | 対応する人間回答、正規化feedback | writer/respond |
| start_review plan_final | Plan ready、Design参照一致 | plan_review |
| advance plan_review | 同一Plan/Designのpassed、hubが選定した候補の処理済み | implement/execute |
| start_review implement | Plan一致、Implement completed、code snapshot一致 | implement_review |
| advance implement_review | 同一Implement/コードのpassed、追加scope処理済み、レポートを含むPRと行コメント確認の監査証拠 | completed |
| revise | changes_required、AIなら自動修正未使用 | writer/revise、事前にcounter消費 |
| retry | incomplete/execution、当該modeのretry未使用 | 新cycleの開始を許可 |
| set_mode自動 | AI自動修正後もchanges_required、またはretry後も実行障害 | humanへ切替 |
| block | 契約不一致・実行継続不能など | 停止理由と再開条件を保存 |
| resume | blocked、解消根拠を確認 | running、phaseを飛ばさない |

Design・Plan finalで成果物に入った未承認の追加は、縮小・除外を指示するrevise gateにする。
revise feedbackは集約reviewにあるrevise gate IDをtargetに指定する。
任意候補の既定は見送り。現在のpassed登録後にhubが選定した全候補を
`wait scope_candidate` で待機し、同じ提示への人間回答を求める。
差し戻しと同じcycleに未処理候補がある場合は、旧aggregateを次のreviewの参考資料として渡す。
現在の成果物で再評価したfindingだけを新cycleへ記録する。

start_invocationで起動を予約し、完了後finish_invocationでownerの出力を登録する。
Flow内のwriterは承認したpending_operation/feedbackだけを使う。
reviewのpassedは評価時・移行時のdigest一致を必須とする。
blockedの採用回答変更は人間へ戻す。PlanでDesign/scope変更が必要なら人間承認付き再計画へ進む。

## audit-log-v2 と内部journal

`audit.md`は`flow/audit-log-v2`の事実履歴。front matterはschema_version/feature_id/created_at。
CLIが`.flow/journal.md`から決定的に生成する。手動編集・自由な追記は行わない。
一件は日時・フェーズ・イベント名・元event IDの見出し、事実、必要なら理由・参照だけを持つ。
フェーズはrunごとのflow.started/flow.transitionedから取得し、単独leafで不明ならstandaloneを示す。
発生日時はoccurred_atを使い、保存日時・digest・snapshot・run/invocation IDは本文へ展開しない。

```markdown
## 2026-10-31T14:20:00+09:00 — implement — 決定 (E-000042)

- 事実：必須security検証の失敗により完了を保留する。
- 理由：未解消のHighが2件残っている。
- 参照：artifacts/implement.md r18
```

### 監査の記録方針

記録対象はフェーズ移行、回答待ち・停止・再開、問題と解消、review結果、feedback、
重要な決定・承認、再計画、タスク単位の検証結果。
読取・検索・通常command開始、TDDの各Red/Green、説明だけの対話は記録しない。
詳細は成果物へ残し、監査には要点とpathを示す。判断依頼と原文回答は一度だけ保存し、再利用はevent IDで参照する。
completed後も新しい課題・変更要求・決定訂正だけを記録する。

review結果はaggregateのpublish、Flowの停止・再開はtransitionから自動生成し、別eventを送らない。
`review.completed / flow.blocked / flow.resumed`は旧履歴の読取専用とし、audit-appendは拒否する。
その他の重要な結果はaction.completedへまとめる。通常操作のaction.startedは不要。
同期全体のaction.startedだけは中断追跡用に保持する。prepared、通常保存、invocation開始/終了、
checkpointの内部処理はjournalだけへ残し、viewへ展開しない。同じ事実を重複記録しない。

`.flow/journal.md`は復旧・重複実行防止・因果参照の正本であり、従来のaudit-log-v1を使う。
`audit.md`はGit保存とcheckpointへ含める。journalはローカルに保持し、どちらのGit保存にも含めない。
両fileは共通CLI以外から編集しない。
CLIはjournalをfsyncした後viewをatomic置換する。欠落・不一致のviewは次操作・検証・再開時に
自動再生成する。表示の不一致だけで停止せず、復旧用journalの破損・未完了保存は従来どおり検査する。
旧audit.mdは明示的なaudit-migrateで原本をjournalへ保持して移行し、旧eventを推測で削除しない。

### 内部journalの形式

front matterはschema_version/feature_id/created_atだけ。本文は`# 監査ログ`に続き、
`## E-000001 — event.type`と1つのyaml blockを追記する。自由な段落を挟まない。
共通fieldはevent_id/event_key/event_type/run_id/invocation_id/occurred_at/recorded_at/actor/caused_by/data。
event_keyは送信側の一意key、event_idは記録処理が付ける連番。
occurred_atは実際の発生時刻、recorded_atは保存時刻。並列の因果関係はcaused_byで表す。
人間回答のactorはhuman。Flowが原文を一度記録する。提示/受領をinteraction_idとprompt_event_idで結ぶ。
記録するのは事実・結論・根拠であり内部思考過程ではない。

### イベント一覧

dataは次の表のfieldをすべて持ち、未知fieldを拒否する。型は「型と必須フィールド」に従う。
`before_sha256`・`after_sha256`などtext型のdigest欄も、送信時は実測SHA-256を指定する。
文字列配列のevidenceは根拠のpathや識別子、reference配列のevidenceは成果物参照を保持する。

| イベント | dataの必須フィールド（field:型） |
| --- | --- |
| flow.started | state:flow-state; request_path:text |
| flow.transition_prepared | action:text; before_sha256:text; after_sha256:text; after:flow-state; evidence:reference[]; request_sha256:sha256; before:flow-state; arguments:json-object |
| flow.transitioned | prepared_event_id:text; action:text; before_revision:integer>=1; after_revision:integer>=1; from_phase:text; to_phase:text; from_state:text; to_state:text; evidence:reference[] |
| flow.transition_aborted | prepared_event_id:text; reason:text |
| artifact.update_prepared | target_path:text; before_sha256:text\|null; after:reference; operation:text; change:text; reason:text; sections:text[]; references:text[]; old_status:text\|null; new_status:text\|null; request_sha256:sha256 |
| artifact.updated | prepared_event_id:text; artifact:reference |
| artifact.update_aborted | prepared_event_id:text; reason:text |
| invocation.started | component:text; operation:text; inputs:reference[] |
| invocation.completed | outputs:reference[] |
| invocation.failed | reason:text; evidence:text[] |
| action.started | action:text; detail:text |
| action.completed | action:text; result:text; evidence:text[] |
| decision.made | decision:text; rule_id:text; reason:text; evidence:text[]; assumptions:text[] |
| interaction.presented | interaction_id:text; kind:text; target:reference; question_ids:text[]; text:text |
| interaction.received | interaction_id:text; prompt_event_id:text\|null; text:text |
| feedback.created | feedback:reference; origin_event_ids:text[]; mappings:feedback-mapping[] |
| review.completed | review:reference; status:text |
| review.mode_changed | stage:design/plan_decision/plan_final/implement; from:ai/human; to:ai/human; reason:text |
| retry.scheduled | stage:design/plan_decision/plan_final/implement; counter:execution_retry/human_retry/automatic_revision; used:1; reason:text |
| flow.blocked | reason:text; resume_condition:text |
| flow.resumed | reason:text; evidence:text[] |
| flow.completed | implement:reference |
| checkpoint.prepared | checkpoint:checkpoint; request_sha256:sha256 |
| checkpoint.completed | checkpoint:checkpoint |

feedback-mappingはitem_id:text、origin_ref:textのobject。item_idはfeedback item ID、
origin_refは元の回答・指摘を識別できる参照を保持する。origin_event_idsは対応する監査event ID。
interaction.presentedのkindはwaitと結ぶ場合、waiting.kindのいずれかを使う。
人間からの自発的feedbackはprompt_event_id:nullで記録する。
caused_byはすでに記録されたevent IDだけを指定し、同じevent_keyで異なる内容を再送しない。

CLI専用の予約eventはflow.started、flow.transition_prepared、flow.transitioned、
flow.transition_aborted、artifact.update_prepared、artifact.updated、artifact.update_aborted。
これらはinit/publish/transition/resume-checkが記録し、audit-appendへの直接送信は拒否する。
invocation.started/completed/failedとFlow完了時のflow.completedはtransitionが通常自動記録する。
同じ事実を別のevent_keyで重複記録しない。
読取専用eventを除き、その他は各componentがaudit-appendで記録する。review.mode_changedなどは自動生成されず、
対応するtransitionの結果を確認してcomponentが記録する。復旧時も外部行動の完了を推測しない。

例: 利用者の回答を記録するaudit-appendのrequest。

```yaml
event_key: response-unique-id
event_type: interaction.received
actor: human
run_id: run-001
invocation_id: null
occurred_at: '2026-10-10T12:00:00+09:00'
caused_by: [E-000010]
data:
  interaction_id: question-001
  prompt_event_id: E-000010
  text: Aを採用してください
```

CLIがevent_idとrecorded_atを付けて`.flow/journal.md`へ追記し、audit.mdを生成する。提示に対する回答ではprompt_event_id、
interaction_id、run_idが先行するinteraction.presentedと一致することを確認する。

### 保存と中断

publishとtransitionは、変更前/変更後digestを含むpreparedイベント、対象fileのatomic置換、
completedイベントの順で処理する。stateの遷移イベントは変更前後のsnapshotと操作引数を保持する。
単一lockで監査と保存を直列化し、request IDによる再送を重複実行しない。
未完了preparedが残れば次のmutationを拒否する。
resume-check --recoverは対象が保存後digestなら完了を記録し、保存前digestなら中止を記録する。
保存済みtransitionに対応するinvocation.started/completed/failed、flow.completedの欠落も検出する。
resume-check --recoverまたは元のtransition requestの再送で、保存済み引数から監査だけを補完する。
補完eventのoccurred_atは元の遷移時刻、recorded_atは補完時刻とする。外部操作は再実行しない。
欠落監査を解消するまでは別の保存・監査・状態更新を拒否する。invocation IDは保存済み開始遷移でも使用済みと判定する。
両方と不一致なら自動修復せず停止する。中止した要求の再実行には新request IDを使う。
末尾が途中のjournalは読み飛ばさず拒否し、原本を保存して人間へ修復を求める。
外部操作の完了は推測しない。active invocationは実態と証拠を確認して登録または停止する。
履歴は訂正イベントで補正する。暗号学的な改ざん防止や複数fileの完全transactionを保証しない。

## 再計画とチェックポイント（4.11.0）

request_replanは進行中invocationがないこと、現在参照とcheckpointの一致、現在stateより後の
checkpoint監査地点、kind replanの提示eventを検証し、phase replanningへ移す。
completedからの通常操作は終端のまま、request_replanだけを許可する。
begin_replanは提示と結び付くhuman回答とapproval approveを要求する。cancel_replanは未承認時だけ
human回答を根拠に元のstateを復元し、state revisionと監査は前へ進める。
finish_replanは承認後のsync保存event、最新入力参照、対象revisionの増加を検証する。
Planへの戻りではDesignを変更できない。既存成果物の削除・未作成成果物の追加は行わない。
既存Implementは最新Planに対するblockedへ同期する。必要なreview参照をnullにし、cycleとcounterを維持する。
replanは通常stateでは省略またはnull。replanning中はcontext必須でactive invocation/reviewはnull。
承認前はwaiting_for_input、承認後はrunning。resume-checkは承認済み同期中だけ旧artifact参照を
一時的に許容し、通常再開を指示せずattentionを返す。

checkpointは既存Git HEADを親とした専用commitとlocal tagで保存する。現在のHEAD・indexは変更しない。
feature directoryと明示pathsの内容を保存し、lockは除く。無関係な作業fileの未保存変更は含めない。
監査の保存地点はaudit_event_idで示し、commit/tag結果を後続eventへ追記する。
checkpoint.prepared/completedはCLI専用。直接audit-appendせずcheckpoint commandが保存する。
再送はfingerprintを照合し、未完了ならcheckpoint-recoverでcommit/tagを検査する。
未完了checkpointがあれば他mutationを拒否し、resume-checkは外部操作を繰り返さずattentionを返す。
未作成tagの作成はcreate_missing_tag:trueで明示した場合だけ行う。
checkpoint-restoreは新しいbranchだけを作り、checkout・reset・push・Flow再開はしない。
過去snapshotの参照はGit commit内のbytesと照合し、現在成果物のrevision変更で無効扱いにしない。

## Implement reviewのコード固定と完了

code-snapshotは新しいphase境界契約ではなく、Implementとreviewへ埋め込む補助型。
fieldはrepository（Git rootの絶対path）、base_commit/head_commit（完全commit ID）、tree_sha256（SHA-256）。
開始時HEADをbase_commitとして固定し、初期in_progressで保存する。修正時にbaselineやrepositoryを変更しない。
head_commitはImplement.commitと一致させ、code-snapshot commandの返却をそのまま使う。
baseはheadの祖先、headは現在HEADの祖先であることが必要。
code treeはheadの全追跡fileのmode/object ID/pathから算出し、feature directory自身だけを除外する。
レビューはbase..headの差分と関連コードを読み、feature metadataだけの後続commitは許容する。
未commit変更（indexを含む）・非ignore未追跡file・head後のコード変更は拒否する。
feature directoryがrepository rootなら除外範囲が全体となるため拒否する。
別repositoryにも対応する。関係ない未commitコードがある場合も自動でstash/commitせず分離を求める。
snapshotはレビュー開始、source保存、集約、phase移行で再照合する。コード変更後の旧passedを再利用しない。

Implement reviewの対象statusはcompleted、review_stageとphaseはimplement、designはnull。
sourceとaggregateのcodeは対象Implementと一致する。Plan参照と現在のDesign入力も再検証する。
reviews/counters/cycle_countersへimplement key、review_modeへimplement modeを持つ。
状態はimplementからstart_review(stage implement)でimplement_reviewへ進む。passed後に
レポートをPRへ含め、必要な行コメントを投稿する。FlowがGitHub上の結果を既存のaction.completedへ
記録し、advanceがその証拠と現行レビューを照合してcompletedとする。詳細は[CLIの完了手順](cli.md#implement-reviewからの完了)を参照する。
Implementから直接advanceは拒否する。自動修正・実行retry・human retryの各上限は他stageと同じ1回。
changes_requiredはphase implement/revise feedbackをFlowが保存し、reviseでexecuteへ戻す。
executorはPlanとfeedbackだけを受け取り、修正・必須検証・新commit後に新cycleで再評価する。
human_decisionは通常answerでは処理せず、人間承認付きDesign/Plan再計画へ接続する。
追加scopeはstatusへ影響せず、採用済みでもPlan外なら再計画する。
旧Flow stateに追加keyを暗黙補完しない。旧成果物・旧stateの一括移行はこの変更に含めない。

## 共通割り込み（Flow内部）

[割り込み手順](interrupts.md)に従い、phase/stateを保持してinterruptsを管理する。
これはflow-state-v2内の内部型で、phase境界のrequest/result契約や独立成果物を追加しない。
旧v2のinterrupts省略は許容し、読取時は補完保存しない。初回の割り込み操作で明示的に追加する。
queuedはbasis/result/presentation/outcomeがnull、runningはbasisあり、result_readyはresultあり、
completedはresult/presentation/outcomeあり。同時にrunning/result_readyとなるのは1件だけ。
受付順で開始し、処理中は通常transitionとphase成果物のpublishを拒否する。feedbackの準備は許可する。
進行中invocationはqueued段階でfinish/failする。既存pending feedbackがあれば、そのwriter操作だけを先に起動・完了する。
begin_interruptはpending feedbackがある間は拒否する。継続が不適切な場合は実行を強制せず、進行中invocationがなければblock/request_replanへ接続する。
再計画中の受付は同期完了・取り消しまで待機する。

結果・提示・復帰判断はtransitionの引数と前後stateへ保存し、CLIがaudit.mdへ要点を表示する。
既存actionイベントの自由文だけを結果契約として使わない。提示・完了済みのproject_knowledge割り込みに
`disposition: pending`の提案があれば、全提案の採否が記録されるまで通常transition、phase成果物のpublish、
新規割り込みの開始を拒否する。従来の実行から残った進行中invocationの保存・終了は許可する。
待機は既存の提案から導出し、phase/stateの待機fieldは変更しない。
採用は人間回答を要求し、update割り込みを自動受付する。通常の質問回答は既存answerを使う。
知識agentは結果をFlowへ返し、state/journal/auditを編集しない。単独利用ではFlow stateを要求しない。

全effectで結果のknowledge文書の鮮度を検証する。continueのreview入力検証は現在の成果物・Design入力を
対象としたものだけに行い、旧対象のreviewは構造・digestだけを確認する。旧reviewを現在の承認へ流用しない。
既存の明示承認はdecide_interrupt_proposalの任意引数approved_scope（location/change）で対応付ける。
対象割り込みのorigin_event_idsに含まれる人間回答と、提案に一致するscopeを必須とし、原文の再記録は行わない。
これはtransition内部の引数であり、phase境界の新契約・永続成果物は追加しない。
