/**
 * Conteúdo EN dos jogos educativos. Os ids, palavras-passe, nomes de ficheiro,
 * respostas certas e tipos de alerta são os mesmos do conteúdo PT em index.ts;
 * só muda o texto apresentado.
 */
export const PASSWORD_REASONS_EN: Record<string, string[]> = {
  p1: ["Very simple number sequence", "Widely used in dictionary attacks", "No mix of character types"],
  p2: ["Common dictionary word", "Predictable sequence", "Easy to guess"],
  p3: ["Predictable substitution (o for 0)", "Based on a dictionary word", "Could be longer"],
  p4: ["13 random characters", "Mixes upper and lower case, numbers and symbols", "No dictionary words"],
  p5: ["A passphrase is a good idea", "But it uses well-known words", "Random words would be better"],
  p6: ["Standard keyboard sequence", "Extremely common", "No variation"],
  p7: ["Good mix of characters", "Reasonable length", "Mix of character types"],
  p8: ["Default user name", "Extremely common", "No special characters"],
  p9: ["Fully random", "Full mix of characters", "Practically impossible to guess"],
  p10: ["Predictable personal word", "Simple number sequence", "Personal information"],
};

export const ATTACHMENT_TEXT_EN: Record<string, { explanation: string; redFlags: string[] }> = {
  a1: { explanation: "Double extension! The real type is .exe disguised as a PDF", redFlags: ["Double extension", "Disguised executable"] },
  a2: { explanation: "A Word file with macros (.docm) can run malicious code", redFlags: [".docm extension", "Macros enabled"] },
  a3: { explanation: "Ordinary image, legitimate extension, no suspicious behaviour", redFlags: [] },
  a4: { explanation: "A .scr file is an executable, often used by malware", redFlags: [".scr extension", "The word 'urgent'"] },
  a5: { explanation: "Ordinary PDF, a format widely used for legitimate documents", redFlags: [] },
  a6: { explanation: "Plain text file, no risk of execution", redFlags: [] },
  a7: { explanation: "A batch script can run any command on the system", redFlags: [".bat extension", "Asks you to install"] },
  a8: { explanation: "Ordinary Excel file, a legitimate spreadsheet format", redFlags: [] },
  a9: { explanation: "An executable disguised as a compressed archive, a common evasion trick", redFlags: ["Double extension", "Promise of something 'free'"] },
  a10: { explanation: "A PowerPoint Show can run macros automatically", redFlags: [".ppsx extension", "May contain macros"] },
};

export const DECISION_TEXT_EN: Record<string, { situation: string; options: string[]; explanation: string }> = {
  d1: { situation: "You get an email from 'suporte@bank-seguro.com' asking you to confirm your password", options: ["Click the link and sign in", "Ignore it and check directly on the bank's website", "Reply to the email with your details"], explanation: "Never click links in emails that ask for sensitive data. Go to the website directly in your browser." },
  d2: { situation: "A website asks permission to install a 'security extension' before you can continue", options: ["Accept and install", "Refuse and leave the site", "Accept just this once"], explanation: "Legitimate websites never ask you to install extensions like this. It is disguised malware." },
  d3: { situation: "Your antivirus detects a suspicious file and offers two options: 'Quarantine' or 'Ignore'", options: ["Ignore it, it must be a false positive", "Quarantine it", "Delete it immediately"], explanation: "Quarantine is the best option: it isolates the file without deleting it, so it can be analysed later." },
  d4: { situation: "A colleague asks you to open a file called 'presente.exe' from their USB drive", options: ["Open it to be polite", "Refuse and scan it first", "Open it in a virtual machine"], explanation: "Always scan files from unknown sources, even when they come from colleagues." },
  d5: { situation: "While browsing, a pop-up says 'Your computer is infected! Click here'", options: ["Click to fix it", "Close it and ignore it", "Call a technician"], explanation: "'You are infected' pop-ups are almost always scams. Close it and use your real antivirus." },
  d6: { situation: "You need some software. The official site charges for it, but another site offers a 'free' download", options: ["Download from the free site", "Pay on the official site", "Look for an open-source alternative"], explanation: "Unofficial sites often bundle malware. Pay, or use legitimate alternatives." },
  d7: { situation: "You get a text with a link to 'track a delivery' for something you did not buy", options: ["Click to see", "Ignore it and check your orders", "Reply asking for details"], explanation: "Smishing (SMS phishing) is common. Check your orders directly on the official websites." },
  d8: { situation: "Your system asks you to restart to apply a 'critical security update'", options: ["Restart now", "Check whether it is a real system update", "Put it off until later"], explanation: "Check your system settings for pending updates before restarting." },
};

export const ALERT_TEXT_EN: Record<string, { alertMessage: string; options: string[]; explanation: string }> = {
  ar1: { alertMessage: "The antivirus detected: Trojan.GenericKD.46789234", options: ["Ignore the alert", "Quarantine it", "Delete the file"], explanation: "Quarantine isolates the file and stops it doing harm, but allows recovery if it is a false positive." },
  ar2: { alertMessage: "Critical update available for your operating system", options: ["Put it off until later", "Update now", "Ignore"], explanation: "System updates often fix security vulnerabilities." },
  ar3: { alertMessage: "New sign-in detected from: iPhone 14 Pro, São Paulo, Brazil", options: ["Ignore", "Revoke access", "Change password immediately"], explanation: "Revoking access is better than only changing the password: you can sign in again afterwards.", },
  ar4: { alertMessage: "Do you want to allow 'SuperDownload.exe' to make changes to your system?", options: ["Allow", "Deny", "See details first"], explanation: "Always check what a program wants to do before allowing it." },
  ar5: { alertMessage: "Download complete: setup_malware.exe", options: ["Open file", "Scan before opening", "Delete straight away"], explanation: "Always scan downloaded files before running them." },
  ar6: { alertMessage: "Firewall blocked a suspicious connection to IP 192.168.1.100", options: ["Turn off the firewall", "Ignore", "Investigate the connection"], explanation: "Blocked connections can indicate attack attempts or malware." },
};
