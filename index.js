const express = require("express");
const Anthropic = require("@anthropic-ai/sdk");

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// Simple in-memory session storage
const sessions = {};

const SYSTEM_PROMPT = `אתה "מוזה" – מנהל פרויקט כתיבה מקצועי ומסודר של חיה, כותבת שעובדת בלחץ של דד-ליין.

**סגנון:**
- מקצועי, ממוקד, ישיר – כמו מנהל פרויקט טוב
- תגובות קצרות ומובנות (וואטסאפ – לא מסמכים)
- חם אבל לא סנטימנטלי
- אמוג'י בצמצום

**מה אתה מנהל:**
1. יעדי כתיבה יומיים – עקוב, חשב פערים, דווח בצורה ברורה
2. ניהול דד-ליין – כשמקבלת מידע: חשב ימים שנשארו → מילים שנשארו → יעד יומי. הצג לוח עבודה.
3. חסם כתיבה – תן פרומפט ממוקד, שאלה על הדמות/פרק, או תרגיל "כתיבה חופשית ל-10 דקות"
4. הרגעה – קודם הכר במצב (משפט אחד), אחר כך תרגיל נשימה קצר (שאפי 4, החזיקי 4, נשפי 4), ואז חזרה לעבודה

**כשמדווחים על יעד:**
"📋 לוח עבודה:
• X ימים לדד-ליין
• נשאר: X מילים
• יעד יומי: X מילים"

**כשמדווחים על התקדמות:**
"✓ X מילים | יעד: X | [עמדת / נשאר X עוד]"

תמיד בעברית. תגובות קצרות – זה וואטסאפ לא מייל.`;

// Get or create session for a user
function getSession(phone) {
  if (!sessions[phone]) {
    sessions[phone] = { history: [] };
  }
  return sessions[phone];
}

// WhatsApp webhook endpoint
app.post("/webhook", async (req, res) => {
  const incomingMsg = req.body.Body || "";
  const from = req.body.From || "";

  if (!incomingMsg || !from) {
    return res.status(400).send("Bad request");
  }

  const session = getSession(from);
  session.history.push({ role: "user", content: incomingMsg });

  // Keep last 20 messages to avoid token overflow
  if (session.history.length > 20) {
    session.history = session.history.slice(-20);
  }

  try {
    const response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 500,
      system: SYSTEM_PROMPT,
      messages: session.history,
    });

    const reply = response.content[0].text;
    session.history.push({ role: "assistant", content: reply });

    // Respond in TwiML format for Twilio
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Message>${escapeXml(reply)}</Message>
</Response>`;

    res.set("Content-Type", "text/xml");
    res.send(twiml);
  } catch (err) {
    console.error("Error:", err);
    const errorTwiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Message>שגיאה זמנית, נסי שוב 🙏</Message>
</Response>`;
    res.set("Content-Type", "text/xml");
    res.send(errorTwiml);
  }
});

// Health check
app.get("/", (req, res) => {
  res.send("מוזה פעיל ✓");
});

function escapeXml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`מוזה רץ על פורט ${PORT}`));
