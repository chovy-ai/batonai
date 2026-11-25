# Stream 词汇

| 词                | 含义                                              | 定义                                                            |
| ----------------- | ------------------------------------------------- | --------------------------------------------------------------- |
| `topic`           | 订阅和推送的精确匹配键。                          | [`Event.Topic`](stream.go)                                      |
| `seq`             | 每种 audience 的递增序号，用于确认和断线补读。    | [`Frame.Seq`](stream.go)                                        |
| `after_seq`       | 客户端请求补读时提供的已收序号。                  | [`Resume`](../../../../proto/batonai/daemon/v1/stream.proto)    |
| `event`           | 某个 topic 的通知，可以携带由业务模块定义的数据。 | [`Event`](stream.go)                                            |
| `resync_required` | 可用的推送历史不足，需要重新取状态。              | [`Frame.Resync`](stream.go)                                     |
| `error`           | WebSocket 连接错误，内容是 `{code, msg}`。        | [`Frame.Error`](stream.go)                                      |
| `heartbeat`       | daemon 用于维持连接的周期心跳帧。                 | [`Heartbeat`](../../../../proto/batonai/daemon/v1/stream.proto) |

`Renderer` 和 `Main` 分别对应渲染进程的业务推送和主进程的原生能力指令。每个连接自己的队列填满时用 `BackpressureCode`（4008）关闭。

`Subscribed` confirms that a connection's requested topics are active. The confirmation is delivered to that connection and stays outside replay history. Topic events carry a JSON string payload, with an empty string reserved for a change signal.
