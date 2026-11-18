export type WithoutStyleOverrides<Props> = Omit<Props, 'className' | 'style'> & {
  className?: never;
  style?: never;
};
