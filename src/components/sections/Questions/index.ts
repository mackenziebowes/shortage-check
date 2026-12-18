export {
  QuestionsSection,
  type QuestionsSectionProps,
} from "./QuestionsSection";

export const componentMeta = {
  name: "QuestionsSection",
  tier: "section",
  useWhen:
    "Answering who is being left out using immigrant, age, gender and PUMF-derived R5 data.",
  avoidWhen: "A single chart or a headline metric without the caveats.",
  example: "<QuestionsSection data={questionsData} />",
} as const;
