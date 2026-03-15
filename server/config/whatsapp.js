import config from "./env.js";

const whatsappConfig = {
  apiVersion: config.whatsapp.apiVersion,
  baseUrl: `${config.whatsapp.apiUrl}/${config.whatsapp.apiVersion}`,
};

export default whatsappConfig;
