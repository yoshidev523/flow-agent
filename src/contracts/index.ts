import { z } from "zod";

// 機械検証の正本。利用者・agent向けの契約はFlow skillのreferences/contracts.mdを参照。
const text = z.string().min(1);
const timestamp = z.iso.datetime({ offset: true });

export const ReferenceSchema = z.strictObject({
  path: text,
  revision: z.number().int().min(1),
  sha256: z.string().regex(new RegExp("^[0-9a-f]{64}$")),
});

export const OptionSchema = z.strictObject({
  id: text,
  text: text,
  impact: text,
});

export const QuestionSchema = z.strictObject({
  id: text,
  question: text,
  required: z.boolean(),
  status: z.enum(["open", "resolved"]),
  options: z.array(OptionSchema).min(2).max(3),
  recommendation: text,
  reason: text,
  assumptions: z.array(text),
  answer: text.nullable(),
});

export const FeedbackResultSchema = z.strictObject({
  id: text,
  result: z.enum(["applied", "unresolved"]),
  location: text,
});

export const TaskSchema = z.strictObject({
  id: text,
  files: z.array(text).min(1),
  dependencies: z.array(text),
  completion: text,
  verification: text,
  verification_ids: z
    .array(text)
    .min(1)
    .refine(
      (items) =>
        new Set(items.map((item) => JSON.stringify(item))).size ===
        items.length,
      "Duplicate array items",
    ),
});

export const TaskProgressSchema = z.strictObject({
  id: text,
  status: z.enum(["pending", "in_progress", "blocked", "completed"]),
  evidence: text,
});

export const VerificationSchema = z.strictObject({
  id: text,
  command: text,
  status: z.enum(["passed", "failed", "not_run"]),
  required: z.boolean(),
  reason: text,
});

export const FailureSchema = z.strictObject({
  kind: z.enum(["execution", "contract"]),
  reason: text,
});

export const JudgmentSchema = z.strictObject({
  id: text,
  question: text,
  background: text,
  options: z.array(OptionSchema).min(2).max(3),
  recommendation: text,
  reason: text,
  answer_format: text,
});

export const FindingSchema = z.discriminatedUnion("classification", [
  z.strictObject({
    id: text,
    classification: z.literal("gate"),
    resolution: z.enum(["revise", "human_decision"]),
    decision_refs: z.array(text),
    target: text,
    problem: text,
    evidence: text,
    instruction: text,
    completion: text,
    judgment: JudgmentSchema.nullable(),
  }),
  z.strictObject({
    id: text,
    classification: z.literal("scope_candidate"),
    decision_refs: z.array(text),
    proposal: text,
    evidence: text,
    impact: text,
    recommendation: text,
    kind: z.literal("task_split").optional(),
  }),
]);

export const VerificationPlanSchema = z.strictObject({
  id: text,
  command: text,
  required: z.boolean(),
});

export const HandoffCheckSchema = z.strictObject({
  id: z.enum([
    "scope",
    "files",
    "responsibilities",
    "interfaces",
    "errors",
    "dependencies",
    "completion",
    "verification",
  ]),
  status: z.enum(["ok", "not_applicable", "pending"]),
  reason: text,
});

// 正本はプロジェクトの文書。これは今回の適用・確認の記録でありルールの複製台帳ではない。
export const KnowledgeDocumentSchema = z.strictObject({
  id: text,
  location: text.regex(/^(?:\/|[a-zA-Z][a-zA-Z0-9+.-]*:)/),
  scope: text,
  status: z.enum(["available", "unavailable"]),
  sha256: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .nullable(),
  version: text.nullable(),
  reason: text,
});
export const KnowledgeCheckSchema = z.strictObject({
  id: text,
  document_ids: z.array(text).min(1),
  rule: text,
  requirement: z.enum([
    "required",
    "recommended",
    "context",
    "assumption",
    "exception",
  ]),
  applicability: text,
  status: z.enum([
    "compliant",
    "non_compliant",
    "not_applicable",
    "unverifiable",
  ]),
  evidence: text,
  finding_ids: z.array(text),
});
export const ProjectKnowledgeSchema = z.strictObject({
  discovery: text,
  completeness: z.enum(["complete", "partial"]),
  documents: z.array(KnowledgeDocumentSchema),
  checks: z.array(KnowledgeCheckSchema),
});

export const PhaseArtifactSchema = z.strictObject({
  schema_version: z.literal("flow/phase-artifact-v2"),
  artifact: z.enum(["design", "plan"]),
  revision: z.number().int().min(1),
  status: z.enum(["needs_input", "ready"]),
  producer: text,
  invocation_id: text,
  operation: z.enum(["create", "revise", "respond"]),
  updated_at: timestamp,
  inputs: z.array(ReferenceSchema),
  questions: z.array(QuestionSchema),
  feedback_results: z.array(FeedbackResultSchema),
  tasks: z.array(TaskSchema),
  verification_plan: z.array(VerificationPlanSchema),
  handoff_checks: z.array(HandoffCheckSchema),
  project_knowledge: ProjectKnowledgeSchema.optional(),
});

export const CodeSnapshotSchema = z.strictObject({
  repository: text,
  base_commit: z.string().regex(/^[0-9a-f]{40,64}$/),
  head_commit: z.string().regex(/^[0-9a-f]{40,64}$/),
  tree_sha256: z.string().regex(/^[0-9a-f]{64}$/),
});

export const ImplementArtifactSchema = z.strictObject({
  schema_version: z.literal("flow/implement-artifact-v2"),
  artifact: z.literal("implement"),
  revision: z.number().int().min(1),
  status: z.enum(["in_progress", "blocked", "completed"]),
  producer: z.enum(["flow-implement", "flow-artifact-sync"]),
  invocation_id: text,
  operation: z.literal("execute"),
  updated_at: timestamp,
  plan: ReferenceSchema,
  code: CodeSnapshotSchema.optional(),
  feedback: ReferenceSchema.optional(),
  feedback_results: z.array(FeedbackResultSchema).optional(),
  tasks: z.array(TaskProgressSchema),
  verifications: z.array(VerificationSchema),
  blocker: text.nullable(),
  commit: z.string().regex(new RegExp("^[0-9a-f]{40,64}$")).nullable(),
  project_knowledge: ProjectKnowledgeSchema.optional(),
});

export const ReviewSourceSchema = z.strictObject({
  phase: z.enum(["design", "plan", "implement"]),
  review_stage: z.enum(["design", "decision", "final", "implement"]),
  review_cycle_id: z
    .string()
    .regex(
      new RegExp(
        "^(design|plan-decision|plan-final|implement)-cycle-[0-9]{4,}$",
      ),
    ),
  target: ReferenceSchema,
  design: ReferenceSchema.nullable(),
  code: CodeSnapshotSchema.optional(),
  findings: z.array(FindingSchema),
  failure: FailureSchema.nullable(),
  schema_version: z.literal("flow/review-source-v2"),
  revision: z.literal(1),
  source_id: text,
  source_kind: z.enum(["ai", "human"]),
  project_knowledge: ProjectKnowledgeSchema.optional(),
  status: z.enum(["passed", "changes_required", "blocked", "unable"]),
  created_at: timestamp,
});

export const PhaseReviewSchema = z.strictObject({
  phase: z.enum(["design", "plan", "implement"]),
  review_stage: z.enum(["design", "decision", "final", "implement"]),
  review_cycle_id: z
    .string()
    .regex(
      new RegExp(
        "^(design|plan-decision|plan-final|implement)-cycle-[0-9]{4,}$",
      ),
    ),
  target: ReferenceSchema,
  design: ReferenceSchema.nullable(),
  code: CodeSnapshotSchema.optional(),
  findings: z.array(FindingSchema),
  failure: FailureSchema.nullable(),
  schema_version: z.literal("flow/phase-review-v2"),
  revision: z.literal(1),
  mode: z.enum(["ai", "human"]),
  project_knowledge: ProjectKnowledgeSchema.optional(),
  status: z.enum(["passed", "changes_required", "blocked", "incomplete"]),
  sources: z.array(ReferenceSchema),
  judgments: z.array(JudgmentSchema),
  adoption_candidate_ids: z.array(text).optional(),
  design_replan_candidate_ids: z.array(text).optional(),
  created_at: timestamp,
  source_paths: z
    .array(text)
    .refine(
      (items) =>
        new Set(items.map((item) => JSON.stringify(item))).size ===
        items.length,
      "Duplicate array items",
    ),
});

export const FeedbackItemSchema = z.strictObject({
  id: text,
  kind: z.enum(["change", "answer"]),
  target: text,
  instruction: text,
  evidence: text,
  completion: text,
});

export const PhaseFeedbackSchema = z.strictObject({
  schema_version: z.literal("flow/phase-feedback-v2"),
  revision: z.literal(1),
  phase: z.enum(["design", "plan", "implement"]),
  target: ReferenceSchema,
  operation: z.enum(["revise", "respond"]),
  created_at: timestamp,
  items: z.array(FeedbackItemSchema).min(1),
});

export const CounterSchema = z.strictObject({
  automatic_revision: z.number().int().min(0).max(1),
  execution_retry: z.number().int().min(0).max(1),
  human_retry: z.number().int().min(0).max(1),
});

export const ActiveReviewSchema = z.strictObject({
  stage: z.enum(["design", "plan_decision", "plan_final", "implement"]),
  review_cycle_id: text,
  mode: z.enum(["ai", "human"]),
  target: ReferenceSchema,
  design: ReferenceSchema.nullable(),
  path: text,
  scope_acknowledged: z.boolean(),
  human_source: ReferenceSchema.nullable(),
});

export const InvocationSchema = z.strictObject({
  invocation_id: text,
  component: text,
  operation: text,
  inputs: z.array(ReferenceSchema),
});

export const WaitingSchema = z.strictObject({
  kind: z.enum([
    "writer_question",
    "human_review",
    "review_decision",
    "scope_candidate",
    "implement_blocker",
    "replan",
  ]),
  target: ReferenceSchema,
  question_ids: z.array(text).min(1),
  prompt_event_id: text,
});

export const ReplanSchema = z.strictObject({
  target_phase: z.enum(["design", "plan"]),
  scope: text,
  reason: text,
  prompt_event_id: text,
  response_event_id: text.nullable(),
  checkpoint_event_id: text,
  approved: z.boolean(),
  previous_phase: text,
  before: z.strictObject({
    design: ReferenceSchema.nullable(),
    plan: ReferenceSchema.nullable(),
    implement: ReferenceSchema.nullable(),
  }),
});
export const CheckpointSchema = z.strictObject({
  checkpoint_id: text,
  tag: text,
  commit: z.string().regex(/^[0-9a-f]{40,64}$/),
  parent: z.string().regex(/^[0-9a-f]{40,64}$/),
  paths: z.array(text).min(1),
  artifacts: z.array(ReferenceSchema),
  audit_event_id: text,
  decision_event_ids: z.array(text),
});
export const CheckpointRequestSchema = z.strictObject({
  request_id: text,
  checkpoint_id: text.regex(/^[a-z0-9][a-z0-9-]*$/),
  reason: text,
  paths: z.array(text),
  decision_event_ids: z.array(text),
});
export const CheckpointRecoverSchema = z.strictObject({
  request_id: text,
  create_missing_tag: z.boolean(),
});
export const CheckpointRestoreSchema = z.strictObject({
  request_id: text,
  checkpoint_id: text,
  branch: text,
});

// Internal interruption records extend Flow state; they are not phase-boundary artifacts.
export const InterruptProposalSchema = z.strictObject({
  id: text,
  location: text,
  change: text,
  reason: text,
  disposition: z.enum(["pending", "adopt", "exclude"]),
  response_event_id: text.nullable(),
});
export const InterruptResultSchema = z.strictObject({
  summary: text,
  effect: z.enum(["continue", "revise", "replan", "block"]),
  reason: text,
  feedback: ReferenceSchema.nullable(),
  target_phase: z.enum(["design", "plan"]).nullable(),
  knowledge_update: z.enum([
    "needed",
    "not_needed",
    "updated",
    "unknown",
    "not_applicable",
  ]),
  document_sync: z.enum([
    "needed",
    "not_needed",
    "updated",
    "unknown",
    "not_applicable",
  ]),
  knowledge: ProjectKnowledgeSchema.nullable(),
  proposals: z.array(InterruptProposalSchema),
  unresolved: z.array(text),
  evidence: z.array(text),
});
export const InterruptBasisSchema = z.strictObject({
  phase: text,
  state: text,
  artifacts: z.strictObject({
    design: ReferenceSchema.nullable(),
    plan: ReferenceSchema.nullable(),
    implement: ReferenceSchema.nullable(),
  }),
  reviews: z.strictObject({
    design: ReferenceSchema.nullable(),
    plan_decision: ReferenceSchema.nullable(),
    plan_final: ReferenceSchema.nullable(),
    implement: ReferenceSchema.nullable(),
  }),
});
export const TaskSplitApprovalSchema = z.strictObject({
  candidate_ids: z.array(text).min(1),
  destination: text,
  tasks: z.array(z.strictObject({ id: text, content: text })).min(1),
});
export const TaskSplitReceiptSchema = z.strictObject({
  task_id: text,
  reference: text,
});
const TaskSplitWritebackSchema = TaskSplitApprovalSchema.extend({
  review_cycle_id: text,
  saved: z.array(TaskSplitReceiptSchema),
});
export const InterruptSchema = z.strictObject({
  id: text,
  kind: z.enum(["async_feedback", "project_knowledge", "task_split"]),
  operation: z.enum(["feedback", "assess", "update", "writeback"]),
  origin_event_ids: z.array(text).min(1),
  reason: text,
  parent_id: text.nullable(),
  proposal_id: text.nullable(),
  status: z.enum(["queued", "running", "result_ready", "completed"]),
  basis: InterruptBasisSchema.nullable(),
  result: InterruptResultSchema.nullable(),
  presentation: text.nullable(),
  outcome: z.enum(["continue", "revise", "replan", "block"]).nullable(),
  task_split: TaskSplitWritebackSchema.optional(),
});

export const FlowStateSchema = z.strictObject({
  schema_version: z.literal("flow/flow-state-v2"),
  feature_id: text,
  run_id: text,
  state_revision: z.number().int().min(1),
  phase: z.enum([
    "design",
    "design_review",
    "plan",
    "plan_decision_review",
    "plan_review",
    "implement",
    "implement_review",
    "completed",
    "replanning",
  ]),
  state: z.enum(["running", "waiting_for_input", "blocked", "completed"]),
  artifacts: z.strictObject({
    design: ReferenceSchema.nullable(),
    plan: ReferenceSchema.nullable(),
    implement: ReferenceSchema.nullable(),
  }),
  reviews: z.strictObject({
    design: ReferenceSchema.nullable(),
    plan_decision: ReferenceSchema.nullable(),
    plan_final: ReferenceSchema.nullable(),
    implement: ReferenceSchema.nullable(),
  }),
  review_mode: z.strictObject({
    design: z.enum(["ai", "human"]),
    plan: z.enum(["ai", "human"]),
    implement: z.enum(["ai", "human"]),
  }),
  counters: z.strictObject({
    design: CounterSchema,
    plan_decision: CounterSchema,
    plan_final: CounterSchema,
    implement: CounterSchema,
  }),
  cycle_counters: z.strictObject({
    design: z.number().int().min(0),
    plan_decision: z.number().int().min(0),
    plan_final: z.number().int().min(0),
    implement: z.number().int().min(0),
  }),
  active_review: ActiveReviewSchema.nullable(),
  active_invocation: InvocationSchema.nullable(),
  waiting: WaitingSchema.nullable(),
  blocker: text.nullable(),
  last_transition_event_id: text,
  updated_at: timestamp,
  pending_operation: z.union([
    z.literal("create"),
    z.literal("revise"),
    z.literal("respond"),
    z.literal("execute"),
    z.literal(null),
  ]),
  pending_feedback: ReferenceSchema.nullable(),
  replan: ReplanSchema.nullable().optional(),
  interrupts: z.array(InterruptSchema).optional(),
});

export const AuditEventSchema = z.strictObject({
  event_id: z.string().regex(new RegExp("^E-[0-9]{6,}$")),
  event_key: text,
  event_type: z.enum([
    "flow.started",
    "flow.transition_prepared",
    "flow.transitioned",
    "flow.transition_aborted",
    "artifact.update_prepared",
    "artifact.updated",
    "artifact.update_aborted",
    "invocation.started",
    "invocation.completed",
    "invocation.failed",
    "action.started",
    "action.completed",
    "decision.made",
    "interaction.presented",
    "interaction.received",
    "feedback.created",
    "review.completed",
    "review.mode_changed",
    "retry.scheduled",
    "flow.blocked",
    "flow.resumed",
    "flow.completed",
    "checkpoint.prepared",
    "checkpoint.completed",
  ]),
  run_id: text,
  invocation_id: text.nullable(),
  occurred_at: timestamp,
  recorded_at: timestamp,
  actor: text,
  caused_by: z.array(text),
  data: z.record(z.string(), z.json()),
});

export const AuditLogSchema = z.strictObject({
  schema_version: z.literal("flow/audit-log-v1"),
  feature_id: text,
  created_at: timestamp,
});

export const AuditViewSchema = AuditLogSchema.extend({
  schema_version: z.literal("flow/audit-log-v2"),
});

export const contracts = {
  reference: ReferenceSchema,
  option: OptionSchema,
  question: QuestionSchema,
  "feedback-result": FeedbackResultSchema,
  task: TaskSchema,
  "task-progress": TaskProgressSchema,
  verification: VerificationSchema,
  failure: FailureSchema,
  judgment: JudgmentSchema,
  finding: FindingSchema,
  "project-knowledge": ProjectKnowledgeSchema,
  "knowledge-document": KnowledgeDocumentSchema,
  "knowledge-check": KnowledgeCheckSchema,
  "phase-artifact": PhaseArtifactSchema,
  "implement-artifact": ImplementArtifactSchema,
  "review-source": ReviewSourceSchema,
  "phase-review": PhaseReviewSchema,
  "feedback-item": FeedbackItemSchema,
  "phase-feedback": PhaseFeedbackSchema,
  counter: CounterSchema,
  "active-review": ActiveReviewSchema,
  invocation: InvocationSchema,
  waiting: WaitingSchema,
  "flow-state": FlowStateSchema,
  "audit-event": AuditEventSchema,
  "audit-log": AuditLogSchema,
  "audit-view": AuditViewSchema,
  "verification-plan": VerificationPlanSchema,
  "handoff-check": HandoffCheckSchema,
  replan: ReplanSchema,
  interrupt: InterruptSchema,
  "interrupt-basis": InterruptBasisSchema,
  "interrupt-result": InterruptResultSchema,
  "task-split-writeback": TaskSplitWritebackSchema,
  "interrupt-proposal": InterruptProposalSchema,
  checkpoint: CheckpointSchema,
  "checkpoint-request": CheckpointRequestSchema,
  "checkpoint-recover": CheckpointRecoverSchema,
  "checkpoint-restore": CheckpointRestoreSchema,
};

export const eventData = {
  "checkpoint.prepared": z.strictObject({
    checkpoint: CheckpointSchema,
    request_sha256: z.string().regex(/^[0-9a-f]{64}$/),
  }),
  "checkpoint.completed": z.strictObject({ checkpoint: CheckpointSchema }),
  "flow.started": z.strictObject({
    state: FlowStateSchema,
    request_path: text,
  }),
  "flow.transition_prepared": z.strictObject({
    action: text,
    before_sha256: text,
    after_sha256: text,
    after: FlowStateSchema,
    evidence: z.array(ReferenceSchema),
    request_sha256: z.string().regex(new RegExp("^[0-9a-f]{64}$")),
    before: FlowStateSchema,
    arguments: z.record(z.string(), z.json()),
  }),
  "flow.transitioned": z.strictObject({
    prepared_event_id: text,
    action: text,
    before_revision: z.number().int().min(1),
    after_revision: z.number().int().min(1),
    from_phase: text,
    to_phase: text,
    from_state: text,
    to_state: text,
    evidence: z.array(ReferenceSchema),
  }),
  "flow.transition_aborted": z.strictObject({
    prepared_event_id: text,
    reason: text,
  }),
  "artifact.update_prepared": z.strictObject({
    target_path: text,
    before_sha256: text.nullable(),
    after: ReferenceSchema,
    operation: text,
    change: text,
    reason: text,
    sections: z.array(text),
    references: z.array(text),
    old_status: text.nullable(),
    new_status: text.nullable(),
    request_sha256: z.string().regex(new RegExp("^[0-9a-f]{64}$")),
  }),
  "artifact.updated": z.strictObject({
    prepared_event_id: text,
    artifact: ReferenceSchema,
  }),
  "artifact.update_aborted": z.strictObject({
    prepared_event_id: text,
    reason: text,
  }),
  "invocation.started": z.strictObject({
    component: text,
    operation: text,
    inputs: z.array(ReferenceSchema),
  }),
  "invocation.completed": z.strictObject({
    outputs: z.array(ReferenceSchema),
  }),
  "invocation.failed": z.strictObject({
    reason: text,
    evidence: z.array(text),
  }),
  "action.started": z.strictObject({
    action: text,
    detail: text,
  }),
  "action.completed": z.strictObject({
    action: text,
    result: text,
    evidence: z.array(text),
  }),
  "decision.made": z.strictObject({
    decision: text,
    rule_id: text,
    reason: text,
    evidence: z.array(text),
    assumptions: z.array(text),
  }),
  "interaction.presented": z.strictObject({
    interaction_id: text,
    kind: text,
    target: ReferenceSchema,
    question_ids: z.array(text),
    text: text,
  }),
  "interaction.received": z.strictObject({
    interaction_id: text,
    prompt_event_id: text.nullable(),
    text: text,
  }),
  "feedback.created": z.strictObject({
    feedback: ReferenceSchema,
    origin_event_ids: z.array(text),
    mappings: z.array(
      z.strictObject({
        item_id: text,
        origin_ref: text,
      }),
    ),
  }),
  "review.completed": z.strictObject({
    review: ReferenceSchema,
    status: text,
  }),
  "review.mode_changed": z.strictObject({
    stage: z.enum(["design", "plan_decision", "plan_final", "implement"]),
    from: z.enum(["ai", "human"]),
    to: z.enum(["ai", "human"]),
    reason: text,
  }),
  "retry.scheduled": z.strictObject({
    stage: z.enum(["design", "plan_decision", "plan_final", "implement"]),
    counter: z.enum(["execution_retry", "human_retry", "automatic_revision"]),
    used: z.literal(1),
    reason: text,
  }),
  "flow.blocked": z.strictObject({
    reason: text,
    resume_condition: text,
  }),
  "flow.resumed": z.strictObject({
    reason: text,
    evidence: z.array(text),
  }),
  "flow.completed": z.strictObject({
    implement: ReferenceSchema,
  }),
};

export type ArtifactRef = z.infer<typeof ReferenceSchema>;
export type FlowState = z.infer<typeof FlowStateSchema>;
export type PhaseArtifact = z.infer<typeof PhaseArtifactSchema>;
export type ReviewSource = z.infer<typeof ReviewSourceSchema>;
export type PhaseReview = z.infer<typeof PhaseReviewSchema>;
export type PhaseFeedback = z.infer<typeof PhaseFeedbackSchema>;
export type ImplementArtifact = z.infer<typeof ImplementArtifactSchema>;
export type AuditEvent = z.infer<typeof AuditEventSchema>;
export type Finding = z.infer<typeof FindingSchema>;
export type ContractName = keyof typeof contracts;
export type EventType = keyof typeof eventData;
