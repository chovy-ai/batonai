const first: IProbeService = { enabled: true };
const second = { enabled: true } satisfies IProbeService;
const third = { enabled: true } as IProbeService;
export { first, second, third };
