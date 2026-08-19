// Esta función corre en el servidor de Vercel, nunca en el navegador.
// La clave ANTHROPIC_API_KEY vive solo aquí, como variable de entorno.

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método no permitido" });
  }

  const { transcriptText } = req.body || {};
  if (!transcriptText || !transcriptText.trim()) {
    return res.status(400).json({ error: "Falta el texto de la transcripción" });
  }

  const prompt = `A partir de esta transcripción de una reunión de trabajo, identifica las tareas o compromisos que se asignaron a alguien. Ignora la charla que no sea una tarea concreta.

Responde ÚNICAMENTE con un array JSON (sin texto adicional, sin backticks) donde cada elemento tenga estas claves exactas:
- "titulo": string corto y accionable
- "descripcion": string con el contexto relevante (puede ir vacío)
- "prioridad": "alta", "media" o "baja", según la urgencia y el tono usado en la conversación
- "asignado_por": nombre de quien asignó la tarea si se menciona, si no ""
- "fecha_limite": fecha en formato YYYY-MM-DD si se menciona explícita o implícitamente, si no null

Si no hay ninguna tarea clara, responde con un array vacío: []

Transcripción:
${transcriptText}`;

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 2000,
        messages: [{ role: "user", content: prompt }],
      }),
    });

    const data = await response.json();
    const raw = (data.content || []).map((b) => b.text || "").join("").trim();
    const clean = raw.replace(/```json|```/g, "").trim();
    const tasks = JSON.parse(clean);

    return res.status(200).json({ tasks });
  } catch (e) {
    return res.status(500).json({ error: "No se pudo clasificar la transcripción" });
  }
}
