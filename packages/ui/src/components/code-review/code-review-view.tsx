import { memo } from 'react';
import { CodeReviewViewBody, type CodeReviewViewBodyProps } from './code-review-view-body';
import type {
  CodeReviewAnnotation,
  CodeReviewLineClickEvent,
  CodeReviewLineSide,
  CodeReviewSelectedLineRange,
  CodeReviewSelectedLines,
  CodeReviewViewHandle,
} from './diff-patch';
import { DiffWorkerPoolProvider } from './diff-worker-pool-provider';

export type {
  CodeReviewAnnotation,
  CodeReviewLineClickEvent,
  CodeReviewLineSide,
  CodeReviewSelectedLineRange,
  CodeReviewSelectedLines,
  CodeReviewViewHandle,
};

export type CodeReviewViewProps<TData = unknown> = CodeReviewViewBodyProps<TData>;

function CodeReviewViewInner<TData = unknown>(props: CodeReviewViewProps<TData>) {
  return (
    <DiffWorkerPoolProvider>
      <CodeReviewViewBody<TData> {...props} />
    </DiffWorkerPoolProvider>
  );
}

export const CodeReviewView = memo(CodeReviewViewInner) as typeof CodeReviewViewInner;
