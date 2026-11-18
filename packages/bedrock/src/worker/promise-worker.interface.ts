export interface PromiseWorkerRequest<Req> {
  pid: string;
  data: Req;
}

export interface PromiseWorkerRawRequest {
  pid: string;
}

export interface PromiseWorkerResponse<Res> {
  pid: string;
  code: number;
  msg?: string;
  data?: Res;
}
