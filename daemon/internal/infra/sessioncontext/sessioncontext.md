# sessioncontext

`ReadResult` reads the last non-empty assistant message and terminal state of the specified turn. `ListSteps` returns top-level command, file-change and tool-call locators in event order; `ReadStep` returns bounded detail. Limits are `MaxResultBytes` (64 KiB), `MaxDetailBytes` (16 KiB per detail) and `MaxSteps` (50 per page). Truncated text keeps both ends with an omitted-byte marker.

`Send`, `Amend` and `Withdraw` use `agentrun` contracts and never query its tables. Sending joins the caller's transaction, notifies the owner and defers provider work until commit. `Kind=delegation` denotes a hidden system message. Only system submissions can be amended or withdrawn. No authorization or delegation policy belongs here.

Callers must not invoke writes inside an owner change unit that could later overwrite the owner state updated by `OnEvents`. Errors retain their underlying cause; post-commit delivery failures are logged with the session ID.
