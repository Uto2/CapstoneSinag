// Diagnostic UI signals only. No client signal creates a server alert or mastery.
export function struggleSignals(recent:boolean[],topicHistory:number[],scaffoldFailed=false){return {repeated_error:recent.slice(-5).filter(c=>!c).length>=3,stagnation:topicHistory.length>=4&&topicHistory.at(-1)!<.6&&Math.abs(topicHistory.at(-1)!-topicHistory.at(-4)!)<.02,scaffold_exhausted:scaffoldFailed};}
