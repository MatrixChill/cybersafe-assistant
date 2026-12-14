import type { AppLanguage, TrainingScenario } from "@cybersafe/shared-types";

type ScenarioCopy = Pick<TrainingScenario, "description" | "explanation">;

const english: Readonly<Record<string, ScenarioCopy>> = {
  s1: {
    description: "The official Google account security page.",
    explanation: "The address uses Google's official account domain. HTTPS protects the connection, but HTTPS alone does not establish a site's identity.",
  },
  s2: {
    description: "An urgent request to verify your sign-in details.",
    explanation: "The address imitates PayPal with a digit in its name and uses an unrelated domain. It also lacks HTTPS and uses urgent sign-in language.",
  },
  s3: {
    description: "Technical documentation from Microsoft.",
    explanation: "The address is on Microsoft's official domain, where you would expect to find this documentation.",
  },
  s4: {
    description: "The message promises a gift if you sign in.",
    explanation: "The domain is unrelated to Facebook. The promise of a gift is used to get you to hand over sign-in details.",
  },
  s5: {
    description: "The official Visual Studio Code repository on GitHub.",
    explanation: "The repository belongs to Microsoft's GitHub organisation. A GitHub address alone does not make every repository trustworthy.",
  },
  s6: {
    description: "A security alert asks you to verify your account immediately.",
    explanation: "The address imitates Google's name with digits, uses a different domain and lacks HTTPS. The urgent wording is another warning sign.",
  },
  s7: {
    description: "Amazon's official Brazilian online shop.",
    explanation: "The address uses Amazon Brazil's official domain and an encrypted connection.",
  },
  s8: {
    description: "The message offers free followers if you sign in to Instagram.",
    explanation: "The address is unrelated to Instagram and lacks HTTPS. The free followers are a lure for getting your sign-in details.",
  },
  s9: {
    description: "A page of questions about JavaScript on Stack Overflow.",
    explanation: "The address matches Stack Overflow's official domain and the expected JavaScript questions page.",
  },
  s10: {
    description: "An urgent message asks you to confirm your online banking details.",
    explanation: "The address uses an unrelated domain and lacks HTTPS. Words like ‘urgent’ and ‘verify’ create pressure to act before checking the source.",
  },
};

export function trainingScenarioCopy(scenario: TrainingScenario, language: AppLanguage): ScenarioCopy {
  return language === "en" && Object.hasOwn(english, scenario.id) ? english[scenario.id] : scenario;
}
