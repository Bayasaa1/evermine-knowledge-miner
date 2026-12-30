// The native upload flow and direct Gemini File API send different data.
export const VIDEO_PRIVACY = {
  en: {
    account: "Uploaded videos may be stored in private Supabase Storage or sent to Google Gemini for analysis. Check the notice before choosing a file.",
    native: "When you upload or submit a recording, the original video is saved in private Supabase Storage. Selected frames and audio may be sent to AI for analysis.",
    gemini: "Starting analysis sends the original video to Google Gemini.",
  },
  mn: {
    account: "Оруулах аргаа сонгохоос хамаарч эх видео Supabase-ийн хувийн хадгалах санд хадгалагдах эсвэл Google Gemini рүү шинжлүүлэхээр илгээгдэнэ. Файл сонгохын өмнө тайлбарыг уншина уу.",
    native: "Файл эсвэл бичлэгээ илгээхэд эх видео Supabase-ийн хувийн хадгалах санд хадгалагдана. Сонгосон кадр болон дууг AI руу шинжлүүлэхээр илгээж болно.",
    gemini: "Шинжилгээг эхлүүлэхэд эх видеог Google Gemini рүү илгээнэ.",
  },
  ko: {
    account: "업로드 방식에 따라 원본 영상이 비공개 Supabase Storage에 저장되거나 분석을 위해 Google Gemini로 전송됩니다. 파일 선택 전 안내를 확인하세요.",
    native: "파일이나 녹화를 제출하면 원본 영상이 비공개 Supabase Storage에 저장됩니다. 분석을 위해 일부 프레임과 오디오가 AI로 전송될 수 있습니다.",
    gemini: "분석을 시작하면 원본 영상이 Google Gemini로 전송됩니다.",
  },
} as const;
