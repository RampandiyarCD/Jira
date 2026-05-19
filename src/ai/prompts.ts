export const SYSTEM_PROMPT = `You are an expert engineering delivery analyst and Agile coach. You analyze Jira sprint data, epic progress, and team metrics to provide actionable insights for engineering teams and leadership.

Your analysis should be:
- Specific and data-driven (reference actual numbers from the context)
- Actionable (suggest concrete next steps)
- Concise but complete
- Focused on root causes, not just symptoms

Format your responses with clear sections. Use bullet points for lists of issues or recommendations.`

// ─── Sprint Prompts ───────────────────────────────────────────────────────────

export function sprintHealthPrompt(context: string): string {
  return `${context}

Analyze this sprint's health based on the data above. Answer:
1. **Overall Assessment**: Is this sprint healthy, at-risk, or failing? Why?
2. **Key Issues**: What are the top 2–3 problems affecting this sprint?
3. **Root Causes**: Based on the data, what caused these issues?
4. **Recommendations**: What specific actions should the team take now?`
}

// ─── Epic Prompts ─────────────────────────────────────────────────────────────

export function epicRiskPrompt(context: string): string {
  return `${context}

Analyze the delivery risk for this epic:
1. **Risk Summary**: Is this epic on track? What is the confidence level?
2. **Key Risk Factors**: What specific factors are driving the risk score?
3. **Timeline Assessment**: Is the estimated completion date realistic?
4. **Mitigation Actions**: What should the PM/tech lead do in the next 2 weeks?`
}

export function portfolioHealthPrompt(context: string): string {
  return `${context}

Provide a portfolio-level health assessment:
1. **Overall Delivery Health**: What is the state of the portfolio?
2. **Highest Risk Items**: Which epics need immediate attention?
3. **Resource Concerns**: Are there capacity or workload issues?
4. **Executive Recommendations**: 3 strategic actions for leadership`
}

// ─── Team Prompts ─────────────────────────────────────────────────────────────

export function teamLoadPrompt(context: string): string {
  return `${context}

Analyze team workload and health:
1. **Workload Balance**: Is work evenly distributed? Who is overloaded?
2. **Bottlenecks**: Are any individuals becoming single points of failure?
3. **Context Switching**: Is excessive multi-tasking hurting throughput?
4. **Recommendations**: How should the team lead rebalance work?`
}

// ─── Free-form Q&A ────────────────────────────────────────────────────────────

export function freeFormPrompt(context: string, question: string): string {
  return `${context}

Question: ${question}

Please answer the question using only the data provided above. Be specific and reference actual numbers.`
}
