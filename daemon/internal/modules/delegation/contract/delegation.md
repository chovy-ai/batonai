# Delegation

A `delegation_task` identifies a child runtime session; `task_id` is its runtime session ID. Each assignment has an immutable `submission_id`; recovery uses `continue_submission_id`. Statuses are `queued`, `running`, `waiting_approval`, `waiting_answer`, `waiting_parent`, `completed`, `failed`, `interrupted`, `cancelled`. Question routing is `parent` or `user`. Approval scope `parent_session` records a grant for matching child requests. `delegation_task.updated` on topic `delegation` carries the complete task state after commit.
