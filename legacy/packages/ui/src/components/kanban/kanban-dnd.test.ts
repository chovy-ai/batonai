import { describe, expect, it } from 'vitest';
import {
  createCardDropData,
  createColumnDropData,
  extractCardMoveFromDrop,
  extractColumnMoveFromDrop,
  reorderKanbanIds,
} from './kanban-dnd';

function mockElementRect(rect: Partial<DOMRect>): Element {
  const element = document.createElement('div');
  element.getBoundingClientRect = () =>
    ({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      bottom: 100,
      right: 300,
      width: 300,
      height: 100,
      toJSON: () => ({}),
      ...rect,
    }) as DOMRect;
  return element;
}

describe('kanban-dnd', () => {
  it('extracts cross-column and cross-swimlane card moves with closest edge', () => {
    const targetCardElement = mockElementRect({ top: 100, bottom: 200, height: 100 });
    const targetCardData = createCardDropData(
      {
        kind: 'kanban-card',
        boardId: 'board-1',
        itemId: 'card-2',
        columnId: 'in-progress',
        swimlaneId: 'urgent',
      },
      targetCardElement,
      {
        clientX: 150,
        clientY: 110,
        pageX: 150,
        pageY: 110,
        altKey: false,
        button: 0,
        buttons: 1,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
      },
    );

    const move = extractCardMoveFromDrop(
      {
        source: {
          data: {
            kind: 'kanban-card',
            boardId: 'board-1',
            itemId: 'card-1',
            columnId: 'backlog',
            swimlaneId: 'high',
          },
        },
        location: {
          current: {
            dropTargets: [
              { data: targetCardData },
              {
                data: {
                  kind: 'kanban-cell',
                  boardId: 'board-1',
                  columnId: 'in-progress',
                  swimlaneId: 'urgent',
                  dropDisabled: false,
                },
              },
            ],
          },
        },
      },
      'board-1',
    );

    expect(move).toEqual({
      itemId: 'card-1',
      fromColumnId: 'backlog',
      toColumnId: 'in-progress',
      fromSwimlaneId: 'high',
      toSwimlaneId: 'urgent',
      targetItemId: 'card-2',
      edge: 'top',
    });
  });

  it('ignores card drops on disabled cells, self, or another board', () => {
    const disabledDrop = extractCardMoveFromDrop(
      {
        source: {
          data: {
            kind: 'kanban-card',
            boardId: 'board-1',
            itemId: 'card-1',
            columnId: 'backlog',
          },
        },
        location: {
          current: {
            dropTargets: [
              {
                data: {
                  kind: 'kanban-cell',
                  boardId: 'board-1',
                  columnId: 'done',
                  dropDisabled: true,
                },
              },
            ],
          },
        },
      },
      'board-1',
    );
    expect(disabledDrop).toBeNull();

    const otherBoardDrop = extractCardMoveFromDrop(
      {
        source: {
          data: {
            kind: 'kanban-card',
            boardId: 'board-2',
            itemId: 'card-1',
            columnId: 'backlog',
          },
        },
        location: {
          current: {
            dropTargets: [
              {
                data: {
                  kind: 'kanban-cell',
                  boardId: 'board-1',
                  columnId: 'done',
                  dropDisabled: false,
                },
              },
            ],
          },
        },
      },
      'board-1',
    );
    expect(otherBoardDrop).toBeNull();
  });

  it('extracts horizontal column reorder events', () => {
    const targetColumnElement = mockElementRect({ left: 320, right: 640, width: 320 });
    const targetColumnData = createColumnDropData(
      {
        kind: 'kanban-column',
        boardId: 'board-1',
        columnId: 'review',
      },
      targetColumnElement,
      {
        clientX: 600,
        clientY: 50,
        pageX: 600,
        pageY: 50,
        altKey: false,
        button: 0,
        buttons: 1,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
      },
    );

    const move = extractColumnMoveFromDrop(
      {
        source: {
          data: {
            kind: 'kanban-column',
            boardId: 'board-1',
            columnId: 'backlog',
          },
        },
        location: {
          current: {
            dropTargets: [{ data: targetColumnData }],
          },
        },
      },
      'board-1',
    );

    expect(move).toEqual({
      columnId: 'backlog',
      targetColumnId: 'review',
      edge: 'right',
    });
  });

  it('reorders ids relative to target edge or appends when target is omitted', () => {
    expect(reorderKanbanIds(['a', 'b', 'c'], 'c', 'a', 'top')).toEqual(['c', 'a', 'b']);
    expect(reorderKanbanIds(['a', 'b', 'c'], 'a', 'b', 'bottom')).toEqual(['b', 'a', 'c']);
    expect(reorderKanbanIds(['a', 'b', 'c'], 'a', 'c', 'right')).toEqual(['b', 'c', 'a']);
    expect(reorderKanbanIds(['a', 'b'], 'c')).toEqual(['a', 'b', 'c']);
  });
});
