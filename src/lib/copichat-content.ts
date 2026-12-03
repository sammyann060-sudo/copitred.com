export type CopiChatLibraryItem = {
  title: string;
  body: string;
  kind: "education" | "research" | "motivation";
};

type Series = {
  title: string;
  kind: "education" | "research";
  parts: [string, string, string, string, string, string, string];
};

// Each series has seven short installments. The library is interleaved by
// installment so the assistant moves between article excerpts, research,
// and practical education instead of posting one entire series at once.
const series: Series[] = [
  {
    title: "Copy trading, explained",
    kind: "education",
    parts: [
      "Copy trading describes tools that let a person use another trader's activity or ideas as an input to their own decisions. The exact process differs by service, so first check whether you are receiving a signal, confirming each trade, or authorizing automatic execution.",
      "A signal is information about a possible trade. It is not a promise, and it may arrive late or be based on incomplete information. Review what the signal means and decide independently whether it fits your plan.",
      "Some services require a user to approve each suggested trade. Others can place trades automatically under an agreed mandate. These are meaningfully different arrangements; read the service description and permissions before you connect or allocate funds.",
      "Copying another person's activity does not copy their circumstances. They may have different objectives, capital, time horizon, experience, or ability to absorb losses. A trade that suits one person may be unsuitable for another.",
      "On CopiTred, users can review available signal or analyst options, check the displayed term and minimum, and choose an amount. Read the current in-app details carefully before opening anything; availability and conditions can change.",
      "A clear process starts with questions: What am I following? How long does it run? What could I lose? What fees or conditions apply? If you cannot answer these, pause and seek clarification before deciding.",
      "Copy trading can make market participation easier to access, but convenience does not remove risk. You remain responsible for understanding the product, the amount at risk, and whether it is appropriate for you.",
    ],
  },
  {
    title: "Research note: roots of social trading",
    kind: "research",
    parts: [
      "There is no single agreed inventor or start date for copy trading. Its modern forms grew alongside online investing, electronic execution, and communities where people could share market ideas and observe other participants.",
      "Social trading adds a social layer to investing: people may discuss ideas, view activity, or learn from other participants. Academic research has studied how people choose whom to mirror and how those relationships form.",
      "The terms copy trading, mirror trading, and social trading are used differently across products. A label alone does not tell you whether a service sends ideas, asks for confirmation, or executes automatically.",
      "As online brokerage tools expanded, strategy sharing became easier to display and distribute. Digital access increased convenience, while also making it important to assess the source, incentives, and quality of information.",
      "In 2023, ESMA published a supervisory briefing on copy-trading services in the EU. It discusses how the service model and a user's role can matter when regulators assess the activity. The rules discussed are EU-specific.",
      "The history of social trading is also a history of changing interfaces: forums and public strategy descriptions gave way to richer profiles, dashboards, alerts, and in some services automated workflows.",
      "Research question: when people follow others, are they learning from useful information, reacting to popularity, or both? A high follower count is not proof of skill, suitability, or future performance.",
    ],
  },
  {
    title: "Research note: how copy trading evolved",
    kind: "research",
    parts: [
      "Early online investor communities made it easier to exchange ideas. Later products added structured strategy profiles and tools that could relay another participant's trades. There was no single universal path; designs varied by provider.",
      "The move from discussion to trade signals changed the user's task. Instead of only reading another person's view, a user might receive a time-sensitive instruction and decide whether to act.",
      "Automation changed the relationship again. Some models let a user confirm each trade; other models can execute automatically. ESMA's 2023 briefing describes why the distinction matters in its EU supervisory context.",
      "Mobile apps and connected systems made account monitoring more immediate. Faster access can be useful, but it can also encourage rushed decisions. A pause to check terms and risk remains valuable.",
      "Today's services can combine social features, signals, portfolio tools, and automated execution. Two platforms using similar labels may provide different services, controls, costs, and protections.",
      "Regulatory attention has evolved with the products. ESMA's copy-trading briefing discusses information, costs, suitability, product governance, and trader qualifications under the EU framework. Requirements differ by country and service.",
      "A useful way to study this evolution is to compare the user's control at each stage: observe an idea, receive a signal, confirm an order, or delegate execution. More automation means understanding permissions becomes even more important.",
    ],
  },
  {
    title: "Signals, terms, and trade mechanics",
    kind: "education",
    parts: [
      "A trading signal usually describes a possible action or market setup. Before using one, check who produced it, when it was produced, what market it concerns, and whether its stated validity has expired.",
      "A signal's expiry matters. A message seen after the stated time may no longer represent the same conditions. Do not assume an old code or recommendation remains valid.",
      "A trade term describes how long an arrangement may remain open or when it may settle. Read the platform's current description; do not infer a term from a label or from someone else's post.",
      "Minimum amounts and eligibility rules can apply. Confirm these in the product before acting. A group message is not a substitute for the current terms displayed in your account.",
      "Keep the signal separate from the decision. A signal can be one input, but your amount, objectives, and ability to handle a loss are personal decisions.",
      "If the signal's source, timestamp, or meaning is unclear, do not fill in the gaps with assumptions. Ask for clarification and wait until you can verify the relevant details.",
      "After a trade closes, review what actually happened and compare it with the information available when you decided. A single outcome cannot establish whether a method is reliable.",
    ],
  },
  {
    title: "Before you follow a signal: a checklist",
    kind: "education",
    parts: [
      "Checklist, part one: identify what the signal refers to. Confirm the asset or market, direction if applicable, time period, and source. If any key detail is missing, pause.",
      "Checklist, part two: confirm the timestamp and validity window. Markets move and circumstances change; an older message may not describe the current setup.",
      "Checklist, part three: read the trade term and any minimum or other conditions in the platform. Do not rely on screenshots or forwarded messages as the final source of current terms.",
      "Checklist, part four: decide how much you can afford to put at risk. Do not borrow or use money needed for rent, food, bills, healthcare, or other essentials.",
      "Checklist, part five: ask what could go wrong. Consider market movement, timing, execution, platform rules, and the possibility of losing some or all of the amount allocated.",
      "Checklist, part six: check whether you are acting under pressure. Urgency, fear of missing out, or group excitement are reasons to slow down and review the facts.",
      "Checklist, part seven: keep a record of why you acted, what information you used, and the result. Reviewing decisions over time can reveal habits that a single win or loss hides.",
    ],
  },
  {
    title: "Risk basics for copy trading",
    kind: "education",
    parts: [
      "Risk is the possibility that the outcome differs from what you expect, including losing money. In trading, losses can happen even when a strategy has worked before.",
      "Past performance is historical information, not a guarantee. Conditions, execution, and market behavior can change, and past results may not repeat.",
      "Set a personal loss limit before making a decision. A limit cannot prevent every loss, but it can help you avoid increasing exposure impulsively after a setback.",
      "Position size affects how much money is exposed. Consider the possible loss in actual currency, not only as a percentage or as a number on a screen.",
      "Leverage, where present, can magnify both gains and losses. Confirm whether leverage is involved and understand how it affects the amount you could lose.",
      "Do not treat a string of wins as proof that risk has disappeared. Winning streaks can increase confidence just as losing streaks can trigger attempts to recover money quickly.",
      "If you cannot afford to lose the amount, do not allocate it to a trade. Protecting essential savings is more important than joining a particular opportunity.",
    ],
  },
  {
    title: "Research before choosing a trader or strategy",
    kind: "education",
    parts: [
      "Start with the method, not the popularity. Ask how the strategy makes decisions, what markets it uses, and what risks or conditions could make it perform differently.",
      "Look for a complete record, including losing periods and drawdowns, not only selected wins. A short or selectively presented record can give an incomplete picture.",
      "Check how performance is measured. Ask whether fees, open positions, deposits, withdrawals, and risk are reflected consistently. If measurement is unclear, do not assume numbers are comparable.",
      "A strategy's risk profile matters as much as its return history. Two strategies with similar past gains may have taken very different levels of risk to achieve them.",
      "Consider whether the strategy's time horizon matches your own. A method designed for frequent short-term activity may not fit someone who cannot monitor it or tolerate volatility.",
      "Look for conflicts of interest and incentives. Understand whether a trader, platform, or promoter may be paid when people follow a strategy or place trades.",
      "Research is not certainty. Even a careful review cannot predict future results; its purpose is to help you understand what you are choosing and what remains unknown.",
    ],
  },
  {
    title: "Behavior and social-trading psychology",
    kind: "research",
    parts: [
      "People often use social information when choices are uncertain. In trading, that can mean paying attention to another person's activity—but popularity may not equal quality.",
      "Fear of missing out can make a time-sensitive post feel more urgent than it is. Take a pause and check the facts before acting on group momentum.",
      "Herd behavior occurs when people follow what others appear to be doing. A crowded decision can still be wrong, and a popular signal can still lose money.",
      "Confirmation bias can lead us to notice evidence that supports a decision and ignore evidence against it. Before following a strategy, write down what would make you change your mind.",
      "Loss aversion may make a loss feel more painful than an equivalent gain feels satisfying. That can lead to holding too long or taking extra risk to recover. A pre-set plan can help.",
      "A public leaderboard may draw attention to recent success while hiding risk, volatility, or a short track record. Ask what information is missing before comparing people.",
      "Social learning can be useful when it exposes you to different ideas. It becomes risky when observing others replaces understanding the decision for yourself.",
    ],
  },
  {
    title: "Diversification and concentration",
    kind: "education",
    parts: [
      "Concentration means having a large share of your exposure tied to one asset, strategy, market, or person. If that one area performs poorly, the effect on you may be larger.",
      "Diversification spreads exposure across different areas. It can reduce dependence on one outcome, but it cannot eliminate market risk or guarantee a positive result.",
      "Several strategies may look different but rely on the same underlying market factors. If they move together, holding all of them may provide less diversification than it appears.",
      "Before adding another strategy, ask whether it truly behaves differently or simply repeats the same exposure. Labels alone do not show how risks relate.",
      "Diversification should fit your objectives, time horizon, and ability to handle losses. More positions are not automatically safer if you do not understand them.",
      "Avoid allocating all available funds to a single idea. Keep essential savings separate from money you choose to put at risk.",
      "Review concentration periodically. Exposure can change as positions move or strategies are added, so yesterday's balance may not represent today's risk.",
    ],
  },
  {
    title: "Reading market research and headlines",
    kind: "education",
    parts: [
      "A headline is a starting point, not a complete analysis. Read the underlying report where possible and note what it says, when it was published, and what evidence it uses.",
      "Check the timestamp and time zone of market information. A price or headline can become stale quickly, especially during fast-moving events.",
      "Separate confirmed facts from interpretation. A report may describe what happened, while its explanation of why it happened is an analyst's view.",
      "Compare more than one reliable source when a claim could affect a decision. Differences in coverage can reveal uncertainty or missing context.",
      "Watch for old stories recirculated as new. Search the date, original source, and whether later updates changed the initial account.",
      "Economic data can be revised, and early estimates may differ from later figures. Check whether a number is preliminary or final before drawing conclusions.",
      "A market reaction does not prove a headline caused the move. Many factors can affect prices at once; avoid simple explanations when the evidence is uncertain.",
    ],
  },
  {
    title: "Using CopiTred thoughtfully",
    kind: "education",
    parts: [
      "CopiTred's trade screen displays available signal or analyst choices. Read the details shown there and make sure the option is available before deciding to open a trade.",
      "Check the minimum amount shown for the selected option. A minimum is a platform condition, not a recommendation about how much you should allocate.",
      "The account dashboard helps you review open and completed activity. Use it to keep track of what you chose and to understand the status shown for each trade.",
      "A group message can help share information, but it may not include every current condition. Confirm details in the platform before taking action.",
      "If something in the interface is unclear, ask support before sending funds or opening a trade. Never share passwords, one-time codes, or private keys in a group chat.",
      "Review fees, deposits, withdrawals, identity checks, and account terms on the platform before use. Confirm the latest information because settings and conditions may change.",
      "Use the platform at your own pace. You do not need to act on every signal or follow every strategy that appears in a group.",
    ],
  },
  {
    title: "A trader's review habits",
    kind: "education",
    parts: [
      "Before a trade, write down the reason, the amount at risk, and the condition that would make you exit or reconsider. A short plan can reduce decisions made in the heat of the moment.",
      "After a trade, record what you knew at the time—not only what you learned afterward. This helps separate a sound process from a lucky outcome.",
      "Review losses without rushing to recover them. Ask whether the original plan was followed and whether the size of the risk was appropriate for you.",
      "Review gains with the same care as losses. A profitable outcome can still come from a weak process or excessive risk.",
      "Look for patterns across many decisions, not one dramatic result. A journal can help you notice overtrading, inconsistent sizing, or decisions driven by emotion.",
      "Take breaks when tired, upset, or distracted. Clear thinking is part of risk management, and stepping away is a valid decision.",
      "A useful review ends with one practical adjustment, not a promise to never make a mistake. Learning is gradual; disciplined habits matter more than dramatic predictions.",
    ],
  },
];

const educationPosts: CopiChatLibraryItem[] = Array.from({ length: 7 }, (_, partIndex) =>
  series.map((topic) => ({
    kind: topic.kind,
    title: `${topic.title} · ${partIndex + 1}/7`,
    body: topic.parts[partIndex],
  })),
).flat();

const motivations: CopiChatLibraryItem[] = [
  { kind: "motivation", title: "A steady start", body: "Take one useful step today: read carefully, ask a good question, and give yourself time to decide." },
  { kind: "motivation", title: "Learn together", body: "Share what you learn and make room for thoughtful questions. Good decisions begin with understanding." },
  { kind: "motivation", title: "Patience matters", body: "There is no need to rush every opportunity. Waiting until you understand the details is a strong choice." },
  { kind: "motivation", title: "Build a habit", body: "Small habits—checking dates, writing down a plan, and reviewing outcomes—can make learning more consistent." },
  { kind: "motivation", title: "Stay curious", body: "Keep asking how a strategy works, what could go wrong, and what information is still missing." },
  { kind: "motivation", title: "A thoughtful day", body: "Make space for learning and clear decisions. Your plan should reflect your own goals and comfort with risk." },
  { kind: "motivation", title: "Progress over pressure", body: "You do not have to follow every signal. Take your time and choose only when the details make sense to you." },
  { kind: "motivation", title: "Ask before acting", body: "When a term is unclear, asking for an explanation is better than guessing. Understanding comes before action." },
  { kind: "motivation", title: "Keep perspective", body: "One result does not define a strategy or a person. Stay focused on process, evidence, and sensible risk limits." },
  { kind: "motivation", title: "Make room to reflect", body: "A short pause to review your choices can be more useful than reacting quickly to every market update." },
  { kind: "motivation", title: "Support the group", body: "Helpful communities make room for questions, share sources, and respect each person's right to decide." },
  { kind: "motivation", title: "Keep learning", body: "Markets and tools change. Stay open to new information and revisit your assumptions when the facts change." },
];

export const COPICHAT_CONTENT_LIBRARY = [...educationPosts, ...motivations];

const openingLines = [
  "Every big goal starts with a first step, and yours deserves more than guesswork.",
  "The future you want is built one informed decision at a time.",
  "Markets can move fast. Confidence starts with knowing what you are looking at.",
  "Curiosity can open a door; understanding helps you decide whether to walk through it.",
  "Imagine exploring new strategies without losing sight of your own goals.",
  "Your hard-earned money deserves a thoughtful plan before it meets the market.",
];

const copitredClosings = [
  "For a clear place to explore copy trading, make Copitred your first stop: compare available signals and analyst options, review each term and minimum, and decide at your own pace. Explore Copitred today with the details in front of you.",
  "Your next move deserves more than guesswork. Copitred brings available signal and analyst options together, with each term and minimum ready for you to review. Visit Copitred, compare what is available, and choose only if it fits your plan.",
  "Ready to turn curiosity into a better-informed next step? Start with Copitred: explore the available copy-trading options, check the term and minimum, and make your own call. Let understanding lead the way.",
  "Put clarity at the heart of your next step. Explore Copitred to review available signals and analyst options, see their terms and minimums, and decide for yourself whether one belongs in your plan.",
];

function stableIndex(value: string, length: number) {
  return [...value].reduce((sum, character) => sum + character.codePointAt(0)!, 0) % length;
}

export function formatCopitredClosing(seed: string) {
  return copitredClosings[stableIndex(seed, copitredClosings.length)];
}

export function formatCopiChatLibraryPost(item: CopiChatLibraryItem) {
  const source = item.title.startsWith("Research note: roots of social trading")
    ? "\n\nFurther reading: MIT research on social-trading relationships: https://dspace.mit.edu/entities/publication/d04baf10-ccf7-4358-9aaf-6716565782e9"
    : item.title.startsWith("Research note: how copy trading evolved")
      ? "\n\nFurther reading: ESMA's copy-trading supervisory briefing (EU context): https://www.esma.europa.eu/document/supervisory-briefing-copy-trading"
      : "";
  const opening = openingLines[stableIndex(item.title, openingLines.length)];
  return `${item.title}\n\n${opening}\n\n${item.body}${source}\n\nTrading involves risk, and you can lose some or all of the amount allocated. This is educational content, not investment advice.\n\n${formatCopitredClosing(item.title)}`;
}
