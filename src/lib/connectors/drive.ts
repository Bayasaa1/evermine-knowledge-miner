export const DRIVE_URL = "https://www.googleapis.com/drive/v3/files";
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const driveTools = [
  {
    name: "drive_list",
    description:
      "List up to 50 files available to Evermind in Google Drive. Optional name substring.",
    readOnly: true,
    inputSchema: { type: "object", properties: { name: { type: "string" } } },
  },
  {
    name: "drive_create_folder",
    description: "Create a folder in Google Drive with the supplied name.",
    readOnly: false,
    inputSchema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
  },
];
