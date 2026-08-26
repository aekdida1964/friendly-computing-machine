import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

// Lazy/Safe initialization of GoogleGenAI SDK
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn("GEMINI_API_KEY is not set. Using smart fallback generation.");
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "15mb" }));

  // Health check endpoint
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", service: "ADS-MAGIC AI Backend", timestamp: new Date().toISOString() });
  });

  // 1. Product Analysis API
  app.post("/api/ai/analyze-product", async (req, res) => {
    try {
      const { product, language = "ar", tone = "persuasive" } = req.body;
      if (!product || !product.name) {
        return res.status(400).json({ error: "Product information is required." });
      }

      const ai = getGeminiClient();
      const prompt = `You are a world-class Direct Response Copywriter, E-commerce Growth Strategist, and Advertising Specialist for ADS-MAGIC.
Analyze the following product deeply and output a comprehensive marketing analysis in ${language === "ar" ? "Arabic" : language === "fr" ? "French" : "English"}.

Product Details:
- Name: ${product.name}
- Category: ${product.category || "General"}
- Price: ${product.price || "N/A"} ${product.currency || "DZD"}
- Description: ${product.description || "N/A"}
- Target Audience Hint: ${product.target_audience || "General consumers"}
- Tone: ${tone}

Return a valid JSON object matching the following structure:
{
  "summary": "Short 2-sentence executive summary of the product's market positioning",
  "target_audiences": [
    {
      "persona": "Name of persona",
      "demographics": "Age, gender, location, income",
      "core_desire": "What they desperately want",
      "triggers": "What triggers them to buy"
    }
  ],
  "pain_points": ["Pain point 1", "Pain point 2", "Pain point 3", "Pain point 4"],
  "benefits_and_usps": ["Unique Selling Proposition 1", "Benefit 2", "Benefit 3", "Benefit 4"],
  "objections_and_counter_arguments": [
    {
      "objection": "Customer hesitation or doubt",
      "counter_argument": "How the ad persuasively dissolves this doubt"
    }
  ],
  "marketing_angles": [
    {
      "name": "Angle Name (e.g., The Pain-Agitation Angle, The Social Status Angle, The FOMO/Scarcity Angle, The Transformation Angle)",
      "hook_concept": "Core idea of the hook for this angle",
      "target_emotion": "Fear of missing out / Pride / Convenience / Relief"
    }
  ],
  "recommended_platforms": ["Facebook", "Instagram", "TikTok"],
  "recommended_creative_formats": ["UGC Video", "Before/After Carousel", "Static Feature Ad"]
}`;

      if (ai) {
        const response = await ai.models.generateContent({
          model: "gemini-3.7-flash",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            temperature: 0.7,
          },
        });
        const text = response.text || "{}";
        const parsed = JSON.parse(text);
        return res.json({ success: true, analysis: parsed });
      } else {
        // High quality fallback if API key is missing during local demo
        return res.json({
          success: true,
          analysis: generateFallbackAnalysis(product, language),
        });
      }
    } catch (error: any) {
      console.error("Error in analyze-product:", error);
      res.status(500).json({ error: error.message || "Failed to analyze product" });
    }
  });

  // 2. Hooks Generation API
  app.post("/api/ai/generate-hooks", async (req, res) => {
    try {
      const { product, angle, platform = "TikTok", language = "ar", count = 6 } = req.body;
      const ai = getGeminiClient();

      const prompt = `You are a viral TikTok & Meta Ads Hook Master. Generate ${count} scroll-stopping, high-converting hooks for this product tailored for ${platform} in ${language === "ar" ? "Arabic" : language === "fr" ? "French" : "English"}.
Product: ${product?.name || "Product"}
Description: ${product?.description || ""}
Selected Angle: ${angle || "General High-Converting"}

Categorize them into hook types:
- Question Hooks (أسئلة صادمة)
- Negative/Warning Hooks (تحذير / تجنب الخطأ)
- Transformation/Proof Hooks (إثبات النتيجة والتحول)
- Curiosity/Secret Hooks (سر غير متوقع)
- Urgency/FOMO Hooks (ندرة وعرض خاص)

Return a valid JSON array of objects:
[
  {
    "type": "question | warning | transformation | curiosity | urgency",
    "type_label": "Category Label",
    "hook_text": "The exact hook text to grab attention in first 3 seconds",
    "on_screen_text": "Short punchy text overlay for video/image",
    "estimated_retention_score": 94
  }
]`;

      if (ai) {
        const response = await ai.models.generateContent({
          model: "gemini-3.7-flash",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            temperature: 0.8,
          },
        });
        const text = response.text || "[]";
        return res.json({ success: true, hooks: JSON.parse(text) });
      } else {
        return res.json({ success: true, hooks: generateFallbackHooks(product, language) });
      }
    } catch (error: any) {
      console.error("Error in generate-hooks:", error);
      res.status(500).json({ error: error.message || "Failed to generate hooks" });
    }
  });

  // 3. Ad Copy Generation API (AIDA, PAS, BAB, FAB)
  app.post("/api/ai/generate-copy", async (req, res) => {
    try {
      const { product, platform = "Facebook", framework = "AIDA", objective = "sales", language = "ar", tone = "persuasive", brand_kit } = req.body;
      const ai = getGeminiClient();

      const brandDetails = brand_kit ? `Brand Name: ${brand_kit.brand_name}, Slogan: ${brand_kit.slogan || ""}, Tone: ${brand_kit.tone || tone}` : "";

      const prompt = `You are an elite Direct-Response Copywriting Director.
Write 3 distinct high-converting Ad Copy variations for ${platform} using copywriting framework: ${framework} (AIDA, PAS, BAB, or FAB).
Objective: ${objective}
Language: ${language === "ar" ? "Arabic (Modern high-converting marketing Arabic / Darija touch if applicable)" : language === "fr" ? "French" : "English"}
Tone: ${tone}
${brandDetails}

Product:
- Name: ${product?.name}
- Price: ${product?.price} ${product?.currency || "DZD"}
- Description: ${product?.description}

Return a valid JSON array with 3 variations matching:
[
  {
    "variation_name": "Variation 1 (e.g. Pain-Focused PAS / Emotion-Driven AIDA)",
    "headline": "Punchy Main Headline (25-40 chars)",
    "subheadline": "Supporting sub-header",
    "primary_text": "The full body copy formatted with line breaks, emojis, bullet points of key benefits, and emotional resonance.",
    "cta": "Call to Action (e.g., اطلب الآن والدفع عند الاستلام / Shop Now / احصل على خصم 40% اليوم)",
    "framework_breakdown": {
      "hook_or_problem": "...",
      "agitation_or_interest": "...",
      "solution_or_desire": "...",
      "action_or_offer": "..."
    }
  }
]`;

      if (ai) {
        const response = await ai.models.generateContent({
          model: "gemini-3.7-flash",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            temperature: 0.75,
          },
        });
        const text = response.text || "[]";
        return res.json({ success: true, copies: JSON.parse(text) });
      } else {
        return res.json({ success: true, copies: generateFallbackCopies(product, framework, language) });
      }
    } catch (error: any) {
      console.error("Error in generate-copy:", error);
      res.status(500).json({ error: error.message || "Failed to generate ad copy" });
    }
  });

  // 4. Social Posts API
  app.post("/api/ai/generate-social", async (req, res) => {
    try {
      const { product, platform = "Instagram", objective = "engagement", language = "ar" } = req.body;
      const ai = getGeminiClient();

      const prompt = `Create 3 engaging social media posts for ${platform} for this product in ${language === "ar" ? "Arabic" : language === "fr" ? "French" : "English"}.
Product: ${product?.name}
Description: ${product?.description}
Objective: ${objective}

Return a valid JSON array of 3 objects:
[
  {
    "post_type": "Product Showcase | Educational Carousel Tip | Customer Story / Relatable Post",
    "caption": "Full rich social caption with emojis, storytelling, and engaging hook",
    "cta": "Call to Action for comments/bio link",
    "hashtags": ["#tag1", "#tag2", "#tag3", "#tag4", "#tag5"],
    "visual_idea": "Description of the photo/video asset to pair with this post"
  }
]`;

      if (ai) {
        const response = await ai.models.generateContent({
          model: "gemini-3.7-flash",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            temperature: 0.75,
          },
        });
        return res.json({ success: true, posts: JSON.parse(response.text || "[]") });
      } else {
        return res.json({ success: true, posts: generateFallbackSocial(product, language) });
      }
    } catch (error: any) {
      console.error("Error in generate-social:", error);
      res.status(500).json({ error: error.message || "Failed to generate social posts" });
    }
  });

  // 5. UGC Video Script Generation API
  app.post("/api/ai/generate-ugc", async (req, res) => {
    try {
      const { product, creator_style = "Relatable Customer", duration = "30s", language = "ar" } = req.body;
      const ai = getGeminiClient();

      const prompt = `You are a viral TikTok & Reels UGC (User Generated Content) Video Director.
Write a high-converting ${duration} UGC video script for a creator styled as "${creator_style}".
Language: ${language === "ar" ? "Arabic (Authentic conversational style with Arabic/Maghrebi ecommerce appeal like COD/الدفع عند الاستلام/توصيل سريع)" : language === "fr" ? "French" : "English"}.

Product:
- Name: ${product?.name}
- Description: ${product?.description}
- Price: ${product?.price} ${product?.currency || "DZD"}

Structure the script in sequential scenes:
1. The 3-Second Viral Hook
2. The Relatable Daily Problem / Frustration
3. The Unboxing / Discovery of the Product
4. The Demonstration & Instant Benefit
5. The Social Proof / Guarantee (e.g. Free Delivery / Pay on Delivery)
6. Clear Strong CTA (Call To Action)

Return a valid JSON object:
{
  "title": "Script Title",
  "estimated_duration": "${duration}",
  "creator_notes": "Lighting, voice tone, camera angle instructions",
  "scenes": [
    {
      "scene_number": 1,
      "time_range": "0:00 - 0:03",
      "visual_action": "What the creator is doing on camera",
      "spoken_dialogue": "Exact words spoken",
      "on_screen_text": "Text graphic overlay",
      "sound_effect_or_vibe": "Sound effect / background music suggestion"
    }
  ]
}`;

      if (ai) {
        const response = await ai.models.generateContent({
          model: "gemini-3.7-flash",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            temperature: 0.75,
          },
        });
        return res.json({ success: true, ugc_script: JSON.parse(response.text || "{}") });
      } else {
        return res.json({ success: true, ugc_script: generateFallbackUgc(product, language) });
      }
    } catch (error: any) {
      console.error("Error in generate-ugc:", error);
      res.status(500).json({ error: error.message || "Failed to generate UGC script" });
    }
  });

  // 6. Static Ad Creative Concept API
  app.post("/api/ai/generate-static-ad", async (req, res) => {
    try {
      const { product, platform = "Facebook", theme = "Modern High Contrast", language = "ar" } = req.body;
      const ai = getGeminiClient();

      const prompt = `You are an Art Director & Performance Marketing Creative Strategist.
Generate 3 distinct static ad design concepts & visual layouts for this product for ${platform}.
Language: ${language === "ar" ? "Arabic" : language === "fr" ? "French" : "English"}

Product:
- Name: ${product?.name}
- Category: ${product?.category}
- Price: ${product?.price} ${product?.currency || "DZD"}
- Description: ${product?.description}

Return a valid JSON array with 3 ad concepts:
[
  {
    "style_name": "e.g. Minimalist Luxury Feature Callout | Problem vs Solution Split | Social Proof Badge Banner",
    "headline": "Big attention headline for banner",
    "subheadline": "Secondary supporting text",
    "badge_text": "e.g. خصم 40% لفترة محدودة | التوصيل متوفر 58 ولاية",
    "cta_button_text": "اطلب الآن | احصل على نسختك",
    "color_palette": {
      "background": "#0F172A",
      "card_bg": "#1E293B",
      "accent": "#F59E0B",
      "text": "#FFFFFF"
    },
    "feature_bullets": ["Key feature 1", "Key feature 2", "Key feature 3"],
    "design_instructions": "Layout hierarchy, imagery placement, focal points",
    "aspect_ratio": "1:1"
  }
]`;

      if (ai) {
        const response = await ai.models.generateContent({
          model: "gemini-3.7-flash",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            temperature: 0.75,
          },
        });
        return res.json({ success: true, concepts: JSON.parse(response.text || "[]") });
      } else {
        return res.json({ success: true, concepts: generateFallbackStaticAds(product, language) });
      }
    } catch (error: any) {
      console.error("Error in generate-static-ad:", error);
      res.status(500).json({ error: error.message || "Failed to generate static ad concepts" });
    }
  });

  // 7. Magic Director (Full Campaign Orchestration in One Click)
  app.post("/api/ai/magic-director", async (req, res) => {
    try {
      const { product, objective = "sales", platform = "All Platforms", language = "ar", tone = "high-converting" } = req.body;
      const ai = getGeminiClient();

      const prompt = `You are the "MAGIC DIRECTOR" AI of ADS-MAGIC.
You take a single product and orchestrate an end-to-end multi-channel advertising campaign ready for immediate launch.
Language: ${language === "ar" ? "Arabic" : language === "fr" ? "French" : "English"}

Product:
- Name: ${product?.name}
- Category: ${product?.category}
- Price: ${product?.price} ${product?.currency || "DZD"}
- Description: ${product?.description}
- Objective: ${objective}

Generate a complete campaign package in valid JSON:
{
  "campaign_title": "Campaign Name",
  "strategic_summary": "3-sentence strategic briefing",
  "key_angle": "The primary psychological trigger to dominate this campaign",
  "viral_hooks": [
    {"type": "Question", "hook": "Hook 1 text"},
    {"type": "Warning/Mistake", "hook": "Hook 2 text"},
    {"type": "Transformation", "hook": "Hook 3 text"}
  ],
  "ad_copies": [
    {
      "platform": "Facebook/Instagram",
      "headline": "Main headline",
      "body": "Full body text with bullet points, emotional benefits, and CTA",
      "cta": "Primary Call To Action"
    },
    {
      "platform": "TikTok",
      "headline": "Punchy headline",
      "body": "Fast-paced conversational body text",
      "cta": "TikTok CTA"
    }
  ],
  "social_post": {
    "caption": "Social media post caption",
    "hashtags": ["#tag1", "#tag2", "#tag3"]
  },
  "ugc_script_summary": {
    "hook": "Opening line",
    "problem": "Pain point setup",
    "solution": "Product reveal",
    "cta": "Closing offer"
  },
  "static_ad_concept": {
    "headline": "Banner headline",
    "badge": "Special offer badge",
    "cta": "Button text",
    "recommended_colors": ["#111827", "#3B82F6", "#10B981"]
  },
  "budget_and_scaling_advice": "Practical advice for daily ad spend budget and testing phase"
}`;

      if (ai) {
        const response = await ai.models.generateContent({
          model: "gemini-3.7-flash",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            temperature: 0.75,
          },
        });
        return res.json({ success: true, campaign: JSON.parse(response.text || "{}") });
      } else {
        return res.json({ success: true, campaign: generateFallbackMagicDirector(product, language) });
      }
    } catch (error: any) {
      console.error("Error in magic-director:", error);
      res.status(500).json({ error: error.message || "Failed to run Magic Director" });
    }
  });

  // 8. Smart URL / Text Product Extractor
  app.post("/api/ai/extract-product", async (req, res) => {
    try {
      const { url, raw_text, language = "ar" } = req.body;
      const ai = getGeminiClient();

      const prompt = `You are a Smart E-commerce Product Scanner.
Extract or synthesize structured product information from the provided URL or raw product text.
Language: ${language === "ar" ? "Arabic" : language === "fr" ? "French" : "English"}

Input Data:
URL: ${url || "N/A"}
Raw Text: ${raw_text || "N/A"}

Return a valid JSON object:
{
  "name": "Product Name",
  "category": "e.g. الإلكترونيات / العناية والجمال / الموضة / المنزل والمطبخ / الصحة واللياقة",
  "price": 3500,
  "currency": "DZD",
  "description": "Engaging 2-paragraph description highlighting features and benefits",
  "target_audience": "Specific description of who buys this",
  "suggested_angles": ["Angle 1", "Angle 2", "Angle 3"]
}`;

      if (ai) {
        const response = await ai.models.generateContent({
          model: "gemini-3.7-flash",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            temperature: 0.5,
          },
        });
        return res.json({ success: true, product: JSON.parse(response.text || "{}") });
      } else {
        return res.json({
          success: true,
          product: {
            name: "ساعة ذكية رياضية Ultra Pro مقاومة للماء",
            category: "الإلكترونيات والأجهزة القابلة للارتداء",
            price: 4900,
            currency: "DZD",
            description: "ساعة ذكية متطورة مع شاشة AMOLED فائقة الوضوح، تدعم تتبع النبض، الأكسجين، النوم، وأكثر من 50 وضعاً رياضياً مع بطارية تدوم 7 أيام متواصلة ومقاومة تامة للماء.",
            target_audience: "الشباب والرياضيون وأصحاب الأعمال الذين يبحثون عن مظهر أنيق وتتبع صحي يومي",
            suggested_angles: ["زاوية الهيبة والأناقة العصرية", "زاوية الصحة وتتبع اللياقة والنشاط", "زاوية توفير المال مقارنة بالماركات العالمية"],
          },
        });
      }
    } catch (error: any) {
      console.error("Error in extract-product:", error);
      res.status(500).json({ error: error.message || "Failed to extract product" });
    }
  });

  // Vite middleware for dev / static for prod
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`ADS-MAGIC SaaS Server running on http://0.0.0.0:${PORT}`);
  });
}

// Fallback Generators for offline / instant prototyping
function generateFallbackAnalysis(product: any, language: string) {
  const name = product?.name || "المنتج المميز";
  return {
    summary: `يتميز ${name} بموقع استراتيجي ممتاز يجمع بين الجودة العالية وحل مشكلة يومية ملحة للمستهلك بسعر تنافسي.`,
    target_audiences: [
      {
        persona: "المتسوق العملي الباحث عن الحلول السريعة",
        demographics: "22-45 سنة، رجال ونساء، مهتمون بالتسوق الإلكتروني",
        core_desire: "الحصول على منتج موثوق يحل المشكلة فورا دون تعقيد",
        triggers: "رؤية تجربة حية، التوصيل السريع والدفع عند الاستلام",
      },
      {
        persona: "عشاق الجودة والمظهر العصري",
        demographics: "20-38 سنة، متواجدون بكثرة على تيك توك وإنستغرام",
        core_desire: "التميز وتجربة أحدث المنتجات الرائجة",
        triggers: "عرض خصم مؤقت، ضمان استرجاع أو استبدال",
      },
    ],
    pain_points: [
      "إهدار الوقت والمال في بدائل مقلدة رديئة الصنع",
      "صعوبة الحصول على نتائج ملموسة بالسرعة المطلوبة",
      "الخوف من الشراء عبر الإنترنت وتلقي منتج غير مطابق للمواصفات",
      "الحاجة إلى حل عملي سهل الاستخدام يومياً دون جهد",
    ],
    benefits_and_usps: [
      "جودة تصنيع متينة ومضمونة 100% مع ضمان استبدال",
      "نتائج واضحة وملموسة من أول استخدام بشهادة آلاف الزبائن",
      "خدمة التوصيل السريع لجميع الولايات مع الدفع عند الاستلام",
      "سعر اقتصادي يوفر أكثر من 40% مقارنة بالبدائل المستوردة",
    ],
    objections_and_counter_arguments: [
      {
        objection: "هل المنتج أصلي وفعال حقاً أم مجرد إعلانات؟",
        counter_argument: "نقدم ضمان المعاينة قبل الدفع عند وصول الموزع لباب منزلك مع ضمان استرجاع كامل.",
      },
      {
        objection: "السعر يبدو مرتفعاً بعض الشيء.",
        counter_argument: "بالنظر إلى المتانة وعمر الاستخدام الطويل، فهو استثمار يوفر عليك تكاليف الاستبدال المتكررة.",
      },
    ],
    marketing_angles: [
      {
        name: "زاوية حل الألم الجذري (Pain-Agitation-Solution)",
        hook_concept: "التوقف عن المعاناة من المشكلة والبدء بحلها في 3 خطوات بسيطة",
        target_emotion: "الارتياح والتخلص من الإحباط",
      },
      {
        name: "زاوية العرض السري المغري (Urgency & Scarcity)",
        hook_concept: "العرض متاح فقط لأول 50 طلب اليوم مع توصيل مجاني",
        target_emotion: "الخوف من تفويت الفرصة (FOMO)",
      },
      {
        name: "زاوية المقارنة الصادمة (Before vs After)",
        hook_concept: "مقارنة المنتج المقلد بالمنتج الأصلي والفرق الشاسع في النتائج",
        target_emotion: "اليقين والثقة في القرار",
      },
    ],
    recommended_platforms: ["Facebook", "Instagram", "TikTok", "WhatsApp"],
    recommended_creative_formats: ["UGC Video سكريبت واقعي", "إعلان مصور بمقارنة واضحة", "كاروسيل المزايا 3 أسباب للشراء"],
  };
}

function generateFallbackHooks(product: any, language: string) {
  const name = product?.name || "هذا المنتج";
  return [
    {
      type: "warning",
      type_label: "تحذير صادم (Stop Scroll)",
      hook_text: `توقف عن شراء أي بديل قبل أن تشاهد ما يفعله ${name} في 30 ثانية فقط!`,
      on_screen_text: "⚠️ لا تكرر نفس الخطأ قبل مشاهدة هذا الفيديو!",
      estimated_retention_score: 96,
    },
    {
      type: "question",
      type_label: "سؤال يلمس نقطة الألم",
      hook_text: `هل ما زلت تعاني من المشكلة نفسها كل يوم؟ إليك الحل النهائي الذي أحدث ضجة!`,
      on_screen_text: "هل تعاني من هذا المشكل يومياً؟ 🤔",
      estimated_retention_score: 93,
    },
    {
      type: "transformation",
      type_label: "إثبات التحول والنتيجة",
      hook_text: `كيف تغيرت تجربتي بالكامل بعد استخدام ${name} لمدة 3 أيام فقط؟ شاهد النتيجة!`,
      on_screen_text: "النتيجة بعد 3 أيام فقط 😱✨",
      estimated_retention_score: 95,
    },
    {
      type: "curiosity",
      type_label: "سر أو خدعة غير متوقعة",
      hook_text: `السر الذي يخفيه المحترفون عنك للحصول على أفضل نتيجة بأقل تكلفة ممكنة...`,
      on_screen_text: "السر الذي لم يخبرك به أحد! 🤫",
      estimated_retention_score: 91,
    },
    {
      type: "urgency",
      type_label: "ندرة وعرض خاص",
      hook_text: `فرصة لن تتكرر: احصل على ${name} الأصلي مع تخفيض 40% والتوصيل حتى باب بيتك!`,
      on_screen_text: "🔥 عرض خاص لأول 50 طلب فقط اليوم!",
      estimated_retention_score: 94,
    },
  ];
}

function generateFallbackCopies(product: any, framework: string, language: string) {
  const name = product?.name || "المنتج المميز";
  const price = product?.price || "3,900";
  const currency = product?.currency || "DZD";

  return [
    {
      variation_name: "النسخة 1: تركيز على الألم والحل الفوري (PAS Framework)",
      headline: `وداعاً للمشكلة مع ${name} الأصلي! 🌟`,
      subheadline: "الحل الأكثر طلباً بضمان الجودة والدفع عند الاستلام",
      primary_text: `هل سئمت من الحلول المؤقتة التي تكلفك الكثير دون فائدة حقيقية؟ 😔\n\nنحن نعلم كم هو محبط أن تدفع مالك في منتجات لا تلبي توقعاتك. لهذا السبب بالتحديد صُمم ${name} ليعطيك النتيجة المثالية التي تستحقها!\n\n✨ لماذا يفضله أكثر من 4,500 زبون؟\n✔️ جودة تصنيع فائقة ومضمونة 100%\n✔️ نتائج سريعة وملموسة من أول استخدام\n✔️ سهل وعملي جداً في الاستخدام اليومي\n✔️ ضمان استبدال مجاني في حالة أي مشكلة\n\n🚚 التوصيل متوفر لجميع الولايات (58 ولاية)\n💰 الدفع عند الاستلام بعد معاينة المنتج بنفسك!\n\n🔥 تخفيض حصري لفترة محدودة: بسعر ${price} ${currency} فقط بدل السعر القديم!`,
      cta: "اطلب الآن عبر الرابط والدفع عند الاستلام",
      framework_breakdown: {
        hook_or_problem: "تسليط الضوء على إحباط الحلول التقليدية غير المجدية",
        agitation_or_interest: "إثارة الرغبة في التخلص من التكاليف المهدرة",
        solution_or_desire: "تقديم المنتج كحل موثوق مع 4 مزايا قاطعة",
        action_or_offer: "تخفيض محدود مع توصيل لـ 58 ولاية ودفع عند الاستلام",
      },
    },
    {
      variation_name: "النسخة 2: أسلوب الجذب والاهتمام والتحفيز (AIDA Framework)",
      headline: `اكتشف السر وراء النجاح الكبير لـ ${name}! 🚀`,
      subheadline: "العرض الخاص مستمر حتى نفاد الكمية المتبقية",
      primary_text: `هل تبحث عن الجودة الحقيقية والراحة التامة؟\n\n${name} ليس مجرد منتج عادي، بل هو استثمار في راحتك اليومية وتوفير وقتك ومجهودك!\n\nلماذا تختاره اليوم؟\n🔹 تقييم 4.9/5 من آلاف المشترين\n🔹 أداء استثنائي وعمر افتراضي طويل\n🔹 تجربة مريحة وسريعة بدون تعقيدات\n\n📦 الكمية المتبقية في المخزن محدودة جداً!\nسارع بحجز طلبيتك الآن واستفد من هدية خاصة وتوصيل سريع حتى باب منزلك.\n\n👇 اضغط على الزر أسفله للطلب فوراً قبل نفاد المخزون`,
      cta: "اشتري الآن واستفد من الخصم",
      framework_breakdown: {
        hook_or_problem: "لفت الانتباه بعنوان جذاب وسؤال مباشر",
        agitation_or_interest: "إبراز التقييمات العالية والمزايا الحصرية",
        solution_or_desire: "خلق رغبة قوية بالحصول على الراحة وتوفير الوقت",
        action_or_offer: "دعوة ملحة للشراء الفوري قبل نفاد الكمية",
      },
    },
    {
      variation_name: "النسخة 3: العرض المباشر وشهادة الثقة (Direct Conversion)",
      headline: `وفر حتى 40% اليوم على ${name} الأصلي 🎁`,
      subheadline: "توصيل سريع حتى باب بيتك + ضمان شامل",
      primary_text: `الفرصة بين يديك الآن! 💥\n\nاحصل على ${name} الأصلي بسعر استثنائي لا يتكرر:\n💵 السعر الترويجي: ${price} ${currency} فقط!\n\n🎁 المزايا المرفقة:\n✅ توصيل سريع حتى باب المنزل في 24-48 ساعة\n✅ حق المعاينة والتأكد من الجودة قبل الدفع\n✅ خدمة زبائن متميزة للإجابة على كل استفساراتكم\n\n👉 املأ استمارة الطلب في 30 ثانية وسيتصل بك فريقنا لتأكيد الطلب!`,
      cta: "احجز طلبيتك الآن قبل انتهاء العرض",
      framework_breakdown: {
        hook_or_problem: "عرض مالي مباشر بخصم واضح",
        agitation_or_interest: "راحة البال مع حق المعاينة والدفع عند الاستلام",
        solution_or_desire: "خدمة عملاء وتوصيل فائق السرعة",
        action_or_offer: "تعبئة استمارة في 30 ثانية",
      },
    },
  ];
}

function generateFallbackSocial(product: any, language: string) {
  const name = product?.name || "المنتج المميز";
  return [
    {
      post_type: "منشور استعراض المزايا والجمالية (Visual Showcase)",
      caption: `كل التفاصيل تصنع الفارق! ✨\n\nعندما تجتمع الأناقة العالية مع الأداء العملي، تكون النتيجة ${name}.\nمصمم بعناية ليرافقك في يومك ويمنحك الراحة التي تستحقها 🌟\n\nأخبرنا في التعليقات: ما هي أكثر ميزة تهمك في هذا المنتج؟ 👇`,
      cta: "الرابط متوفر في البايو للطلب المباشر 🔗",
      hashtags: ["#تسوق_اونلاين", "#منتجات_مميزة", "#توصيل_58_ولاية", "#الجزائر_شوب", "#ecommerce_dz"],
      visual_idea: "صورة عالية الدقة للمنتج من زاوية جمالية مع إضاءة ناعمة وخلفية دافئة.",
    },
    {
      post_type: "منشور تفاعلي / استبيان الرأي (Engagement Question)",
      caption: `سؤال لمحبي المنتجات الذكية والعملية! 🤔💭\n\nلو كان بإمكانك اختيار ميزة واحدة فقط تجعل حياتك أسهل:\n1️⃣ سرعة النتائج الفورية\n2️⃣ متانة وجودة الصنع التي تدوم\n3️⃣ السعر الاقتصادي المناسب\n\nالمفاجأة أن ${name} يجمع كل هذه المزايا معاً! 😍👏 شاركنا رقم خيارك المفضل!`,
      cta: "اكتب رقمك في التعليقات للمشاركة في السحب الأسبوعي!",
      hashtags: ["#تفاعل", "#سؤال_اليوم", "#تسوق_ذكي", "#تجارة_إلكترونية", "#عروض_خاصة"],
      visual_idea: "تصميم كاروسيل من شريحتين يقارن بين الخيارات مع صورة تفاعلية.",
    },
    {
      post_type: "منشور نصائح ومحتوى تعليمي (Educational Carousel)",
      caption: `3 أخطاء شائعة يقع فيها الكثيرون عند شراء هذا النوع من المنتجات ❌ وكيف تتفاداها مع ${name} ✅\n\n1️⃣ الانخداع بالبدائل الرخيصة سريعة التلف\n2️⃣ إهمال التحقق من الضمان وخدمة ما بعد البيع\n3️⃣ الشراء بدون إمكانية المعاينة قبل الدفع\n\nاحرص دائماً على اختيار المنتج الأصلي المضمون 🛡️`,
      cta: "احفظ المنشور للرجوع إليه لاحقاً وشاركه مع صديقك! 📌",
      hashtags: ["#نصائح_تسوق", "#دليل_المشتري", "#منتجات_أصلية", "#نصيحة_اليوم", "#ecommerce"],
      visual_idea: "إنفوجرافيك تعليمي أنيق مكون من 3 بطاقات واضحة.",
    },
  ];
}

function generateFallbackUgc(product: any, language: string) {
  const name = product?.name || "المنتج";
  const price = product?.price || "3,900";
  const currency = product?.currency || "DZD";

  return {
    title: `سكريبت فيديو UGC تيك توك: تجربة حقيقية لـ ${name}`,
    estimated_duration: "30 ثانية",
    creator_notes: "تصوير عمودي بالهاتف (9:16)، إضاءة طبيعية ساطعة، نبرة صوت حماسية وعفوية كأنك تتحدث مع صديقك.",
    scenes: [
      {
        scene_number: 1,
        time_range: "0:00 - 0:03",
        visual_action: "المؤثر ينظر للكاميرا بصدمة ويمسك المنتج بيده وهو يلوح للمشاهد",
        spoken_dialogue: `يا جماعة! إذا ما زلتوا تشتروا المنتجات العادية وما جربتوا ${name}، راكم تضيعوا بزاف!`,
        on_screen_text: "توقف عن إهدار مالك! 😱❌",
        sound_effect_or_vibe: "صوت تنبيه قوي (Whoosh + Record Scratch)",
      },
      {
        scene_number: 2,
        time_range: "0:03 - 0:08",
        visual_action: "لقطة سريعة توضح المعاناة القديمة مع المنتجات الرديئة والتعب",
        spoken_dialogue: "كنت ديما نشري بدائل مقلدة وتخسرلي في أسبوع ونعاود نشري من جديد...",
        on_screen_text: "المعاناة مع البدائل الرديئة 😤",
        sound_effect_or_vibe: "نغمة هادئة محبطة",
      },
      {
        scene_number: 3,
        time_range: "0:08 - 0:16",
        visual_action: "المؤثر يفتح العلبة ويبتسم ويجرب المنتج مباشرة أمام الكاميرا مع لقطة مقربة (Close-up)",
        spoken_dialogue: `حتى لقيت هذا ${name} الأصلي. شوفوا معايا الجودة كيفاش متقونة وكيفاش سهل الاستخدام!`,
        on_screen_text: "جودة أصلية 100% ✨😍",
        sound_effect_or_vibe: "موسيقى تيك توك تريند حماسية ومبهجة",
      },
      {
        scene_number: 4,
        time_range: "0:16 - 0:23",
        visual_action: "استعراض النتيجة النهائية الرائعة وسعادة المؤثر بالتجربة",
        spoken_dialogue: "النتيجة قدامكم، وفر عليا الوقت والجهد وحل المشكل من أول يوم صراحة!",
        on_screen_text: "النتيجة مذهلة وفورية 🚀🔥",
        sound_effect_or_vibe: "موسيقى إيقاعية سريعة",
      },
      {
        scene_number: 5,
        time_range: "0:23 - 0:30",
        visual_action: "المؤثر يشير بإصبعه لأسفل الشاشة ويظهر سعر العرض وطريقة الطلب",
        spoken_dialogue: `وحتى التوصيل يوصل لباب دارك لـ 58 ولاية وتخلص كي تستلم بـ ${price} ${currency} فقط! اطلبوه من الرابط تحت قبل ما يخلص الستوك!`,
        on_screen_text: `توصيل 58 ولاية 🚚 + دفع عند الاستلام 💰`,
        sound_effect_or_vibe: "صوت جرس الكاشير (Cha-ching!)",
      },
    ],
  };
}

function generateFallbackStaticAds(product: any, language: string) {
  const name = product?.name || "المنتج الأصلي";
  const price = product?.price || "3,900";
  const currency = product?.currency || "DZD";

  return [
    {
      style_name: "التصميم الفاخر عالي التباين (Minimalist High-Contrast Showcase)",
      headline: `احصل على ${name} الأصلي اليوم`,
      subheadline: "الأداء والجودة في منتج واحد استثنائي",
      badge_text: `خصم 40% حصري اليوم | ${price} ${currency}`,
      cta_button_text: "اطلب الآن والدفع عند الاستلام",
      color_palette: {
        background: "#0F172A",
        card_bg: "#1E293B",
        accent: "#F59E0B",
        text: "#FFFFFF",
      },
      feature_bullets: [
        "جودة تصنيع متينة تدوم طويلاً",
        "توصيل سريع لجميع ولايات الوطن",
        "ضمان استبدال ومعاينة قبل الدفع",
      ],
      design_instructions: "ضع صورة المنتج في المنتصف مع إضاءة ذهبية خلفية، والعناوين بخط سميك عريض في الأعلى، والشارات المميزة في الأسفل.",
      aspect_ratio: "1:1",
    },
    {
      style_name: "تصميم المقارنة وإبراز المزايا (Feature Highlight Grid)",
      headline: "لماذا يفضله آلاف الزبائن؟",
      subheadline: `كل ما تحتاجه في ${name}`,
      badge_text: "توصيل متوفر 58 ولاية 🚚",
      cta_button_text: "احجز قطعتك الآن ⚡",
      color_palette: {
        background: "#034E43",
        card_bg: "#065F46",
        accent: "#34D399",
        text: "#F0FDF4",
      },
      feature_bullets: [
        "سهولة تامة في الاستخدام اليومي",
        "توفير كبير في التكاليف والوقت",
        "تقييم 4.9 نجوم من المشترين",
      ],
      design_instructions: "تقسيم بصري مريح يعرض المنتج على اليمين مع 3 بطاقات مزايا واضحة على اليسار وزر طلب بلون بارز.",
      aspect_ratio: "1:1",
    },
    {
      style_name: "تصميم العرض الناري (Flash Offer Urgency Banner)",
      headline: "عرض خاص لفترة محدودة جداً! 🔥",
      subheadline: `احصل على ${name} بسعر التخفيض`,
      badge_text: `الكمية المتبقية 12 قطعة فقط!`,
      cta_button_text: "استفد من العرض قبل انتهائه",
      color_palette: {
        background: "#7F1D1D",
        card_bg: "#991B1B",
        accent: "#FBBF24",
        text: "#FEF2F2",
      },
      feature_bullets: [
        "سعر ترويجي لا يتكرر",
        "دفع عند الاستلام بعد المعاينة",
        "هدية مجانية مع كل طلبية",
      ],
      design_instructions: "تصميم حماسي مع شريط تنبيه بالأعلى، وعداد تنازلي أو شارة ندرة، وزر CTA كبير باللون الأصفر الذهبي.",
      aspect_ratio: "1:1",
    },
  ];
}

function generateFallbackMagicDirector(product: any, language: string) {
  const name = product?.name || "المنتج";
  const price = product?.price || "3,900";
  const currency = product?.currency || "DZD";

  return {
    campaign_title: `حملة الإطلاق الشاملة: ${name}`,
    strategic_summary: `ترتكز هذه الحملة على حل نقطة الألم الأساسية للعميل مع تقديم عرض لا يُقاوم يجمع بين الخصم الحصري وضمان الدفع عند الاستلام والتوصيل السريع لـ 58 ولاية.`,
    key_angle: "زاوية القيمة الفائقة مقابل السعر مع إزالة مخاطرة الشراء تماماً (Risk Reversal).",
    viral_hooks: [
      {
        type: "Question",
        hook: `هل كنت تعلم أن 80% من الناس يهدرون أموالهم على منتجات مقلدة قبل تجربة ${name}؟`,
      },
      {
        type: "Warning/Mistake",
        hook: `توقف لحظة! لا تطلب أي منتج مشابه قبل أن تتأكد من وجود هذه الميزات الثلاثة...`,
      },
      {
        type: "Transformation",
        hook: `شاهد كيف تغيّرت تجربة عملائنا بعد 48 ساعة فقط من استلام ${name}!`,
      },
    ],
    ad_copies: [
      {
        platform: "Facebook/Instagram",
        headline: `الحل الأفضل لراحتك مع ${name} الأصلي! 🌟`,
        body: `هل تبحث عن الجودة الحقيقية والنتائج المضمونة؟\n\nنقدم لك ${name} المصمم خصيصاً لتلبية احتياجاتك بأعلى معايير الدقة والمتانة.\n\n✨ أهم المزايا:\n- جودة عالية وأداء استثنائي\n- نتائج ملموسة وسريعة\n- توصيل سريع إلى 58 ولاية\n- الدفع عند الاستلام بعد المعاينة\n\n🔥 استفد من تخفيض 40% اليوم بسعر ${price} ${currency} فقط!`,
        cta: "اطلب الآن عبر الرابط",
      },
      {
        platform: "TikTok",
        headline: `المنتج الذي أحدث ضجة في الجزائر! 🚀`,
        body: `إذا راك تحوس على ${name} الأصلي وما لقيتش وين تشريه، جبناهولك بأفضل سعر مع توصيل حتى لباب دارك!\n\nشوف الفيديو واكتشف علاش كامل راهم يطلبوه 👇`,
        cta: "اضغط على الرابط للطلب فوراً",
      },
    ],
    social_post: {
      caption: `التفاصيل تصنع التميز! 💎 تعرف على ${name}، الخيار الأول لمن يبحث عن الأداء والجودة العالية.\n\nما رأيك في هذا المنتج؟ شاركنا في التعليقات! 👇`,
      hashtags: ["#تجارة_إلكترونية", "#عروض_الجزائر", "#منتج_أصلي", "#توصيل_سريع", "#ecommerce_algeria"],
    },
    ugc_script_summary: {
      hook: "يا جماعة، هذا أحسن منتج جربتو هذا الشهر بلا منازع!",
      problem: "كنت ديما نعاني من المشكل القديم وما لقيتش حل عملي...",
      solution: `حتى وصلني ${name} وجربتو قدامكم والنتيجة خرافية!`,
      cta: "اطلبوه دوك راه كاين تخفيض وتوصيل لباب الدار.",
    },
    static_ad_concept: {
      headline: `وفر حتى 40% على ${name}`,
      badge: "توصيل متوفر لـ 58 ولاية 🚚",
      cta: "اطلب الآن والدفع عند الاستلام",
      recommended_colors: ["#0F172A", "#F59E0B", "#10B981"],
    },
    budget_and_scaling_advice: "ابدأ باختبار ميزانية 10$-15$ يومياً موزعة على نسختين من الإعلانات (UGC Video + Static Ad) مع استهداف المشتريات المباشرة، وعند الوصول لـ ROAS أعلى من 3.5، قم بزيادة الميزانية بنسبة 20% كل يومين.",
  };
}

startServer();
