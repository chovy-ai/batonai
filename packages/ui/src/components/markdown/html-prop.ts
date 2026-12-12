export interface InnerHtmlProp {
  readonly __html: string;
}

export function toInnerHtml(html: string): InnerHtmlProp {
  const result = {} as { __html: string };
  result.__html = html;
  return result;
}
