// QuestionBlock — one numbered question + its answer renderer.
//
// The answer renderer is chosen by question.type from the schema. Empty
// answers always render the muted "No answer provided" placeholder via
// EmptyAnswer — every renderer falls through to that on null/empty values.

import TextAnswer from "./answers/TextAnswer.jsx";
import ChoiceAnswer from "./answers/ChoiceAnswer.jsx";
import MultiChoiceAnswer from "./answers/MultiChoiceAnswer.jsx";
import FileGridAnswer from "./answers/FileGridAnswer.jsx";
import VideoAnswer from "./answers/VideoAnswer.jsx";
import DeclarationAnswer from "./answers/DeclarationAnswer.jsx";
import TeamListAnswer from "./answers/TeamListAnswer.jsx";
import CapTableAnswer from "./answers/CapTableAnswer.jsx";
import LinkAnswer from "./answers/LinkAnswer.jsx";
import { InrAnswer, InvestorsAnswer, RdiExtractionAnswer } from "./answers/RdiAnswers.jsx";

function renderAnswer(question, application, applicationId, signedUrl) {
  const value = application ? application[question.key] : undefined;
  switch (question.type) {
    case "choice":
      return <ChoiceAnswer value={value} options={question.options} />;
    case "multi-choice":
      return <MultiChoiceAnswer value={value} options={question.options} />;
    case "files":
    case "file":
      return <FileGridAnswer value={value} applicationId={applicationId} signedUrl={signedUrl} />;
    case "video":
      return <VideoAnswer value={value} />;
    case "declaration":
      return <DeclarationAnswer application={application} items={question.items} />;
    case "team":
      return <TeamListAnswer value={value} />;
    case "captable":
      return <CapTableAnswer value={value} />;
    case "link":
      return <LinkAnswer value={value} />;
    case "inr":
      return <InrAnswer value={value} />;
    case "investors":
      return <InvestorsAnswer value={value} />;
    case "rdi_extraction":
      return <RdiExtractionAnswer value={value} />;
    case "text":
    default:
      return <TextAnswer value={value} />;
  }
}

export default function QuestionBlock({ question, application, applicationId, signedUrl }) {
  const chipLabel = question.required ? "Required" : "Optional";
  const chipClass = question.required ? "required" : "optional";
  // `required: null` = not a question the applicant answered (e.g. the AI's
  // reading of a document): no Required / Optional chip.
  return (
    <div className="q-block">
      <div className="q-block-head">
        {question.number && <span className="q-block-num">{question.number} →</span>}
        {question.required !== null && <span className={`q-block-chip ${chipClass}`}>{chipLabel}</span>}
      </div>
      <h3 className="q-block-label">{question.label}</h3>
      {question.help && <p className="q-block-help">{question.help}</p>}
      {renderAnswer(question, application, applicationId, signedUrl)}
    </div>
  );
}
