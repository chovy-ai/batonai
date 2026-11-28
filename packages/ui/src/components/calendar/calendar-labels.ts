import { labelDayButton, labelGridcell } from 'react-day-picker';

// Speech input must match the displayed number as a word: "1st" does not match "1".
const numericDay = (label: string) => label.replace(/(\d+)(?:st|nd|rd|th)\b/g, '$1');

export const englishCalendarLabels = {
  labelDayButton: (...args: Parameters<typeof labelDayButton>) =>
    numericDay(labelDayButton(...args)),
  labelGridcell: (...args: Parameters<typeof labelGridcell>) => numericDay(labelGridcell(...args)),
};
