export function Probe() { const service = useService(IDemoService); return <div>{service.model.value}</div>; }
