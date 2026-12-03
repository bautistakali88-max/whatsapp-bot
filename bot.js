const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const client = new Client({
  authStrategy: new LocalAuth(),
  puppeteer: {
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    executablePath: process.env.CHROME_PATH || '/usr/bin/chromium'
  }
});


client.on('qr', qr => {
  console.log('Escanea este QR con WhatsApp:');
  qrcode.generate(qr, { small: true });
});

client.on('ready', () => console.log('Bot listo we 😎'));

// Bienvenida con canción
client.on('group_join', async (notification) => {
  try {
    const chat = await notification.getChat();
    const contact = await notification.getContact();
    const nombre = contact.pushname || contact.number;
    await chat.sendMessage(`¡Qué onda ${nombre}! Bienvenido al grupo rey, ponte cómodo 😎`);

    if (fs.existsSync('./bienvenida.mp3')) {
      const media = MessageMedia.fromFilePath('./bienvenida.mp3');
      await chat.sendMessage(media);
    }
  } catch (e) {
    console.log('Error en bienvenida:', e);
  }
});

client.on('message', async (msg) => {
  const chat = await msg.getChat();
  const texto = msg.body.trim().toLowerCase();

  // MENU
  if (texto === '!menu' || texto === '!comandos') {
    return msg.reply(`*COMANDOS DEL BOT WE*\n\n!cerrar - Cierra el grupo (solo admins hablan)\n!abrir - Abre el grupo\n!musica [nombre] - Manda una rola de la carpeta musica\n!play [nombre/link] - Descarga rola de YouTube\n!sticker - Responde a una imagen pa' hacerla sticker\n!menu - Muestra esto`);
  }

  // CERRAR / ABRIR (solo admins)
  if (chat.isGroup && (texto === '!cerrar' || texto === '!abrir')) {
    try {
      const contacto = await msg.getContact();
      const participante = await chat.getParticipant(contacto.id._serialized);
      if (!participante?.isAdmin) return msg.reply('Nomás los admins we 😅');

      if (texto === '!cerrar') {
        await chat.setMessagesAdminsOnly(true);
        return msg.reply('Grupo cerrado we 🔒');
      } else {
        await chat.setMessagesAdminsOnly(false);
        return msg.reply('Grupo abierto we 🔓');
      }
    } catch (e) {
      return msg.reply('No pude cerrar/abrir we, checa que el bot sea admin');
    }
  }

  // MUSICA LOCAL: !musica nombre
  if (texto.startsWith('!musica')) {
    const nombre = texto.replace('!musica', '').trim();
    if (!nombre) return msg.reply('Ponle nombre we, ej: !musica cartel');

    const carpeta = './musica';
    if (!fs.existsSync(carpeta)) return msg.reply('No hay carpeta musica we');

    const archivos = fs.readdirSync(carpeta);
    const encontrado = archivos.find(f => f.toLowerCase().includes(nombre));
    if (!encontrado) return msg.reply('No encontré esa rola we 😔');

    const media = MessageMedia.fromFilePath(path.join(carpeta, encontrado));
    return msg.reply(media);
  }

  // PLAY YOUTUBE: !play nombre o link
  if (texto.startsWith('!play')) {
    const busqueda = texto.replace('!play', '').trim();
    if (!busqueda) return msg.reply('Pon nombre o link we, ej: !play cartel de santa');

    await msg.reply('Bajando la rola we, aguanta... ⏳');

    const nombreArchivo = `temp_${Date.now()}.mp3`;
    const ruta = path.join(__dirname, nombreArchivo);
    const esLink = busqueda.startsWith('http');
    const comando = esLink
      ? `yt-dlp -x --audio-format mp3 -o "${ruta}" "${busqueda}"`
      : `yt-dlp -x --audio-format mp3 -o "${ruta}" "ytsearch1:${busqueda}"`;

    exec(comando, async (err) => {
      if (err) {
        console.log(err);
        return msg.reply('No pude bajar esa rola we 😔');
      }
      try {
        const media = MessageMedia.fromFilePath(ruta);
        await msg.reply(media);
        fs.unlinkSync(ruta);
      } catch (e) {
        msg.reply('Error al enviar la rola we');
      }
    });
    return;
  }

  // STICKER: responde a imagen con !sticker
  if (texto === '!sticker') {
    try {
      if (msg.hasQuotedMsg) {
        const quoted = await msg.getQuotedMessage();
        if (quoted.hasMedia) {
          const media = await quoted.downloadMedia();
          return msg.reply(media, undefined, { sendMediaAsSticker: true });
        }
      }
      if (msg.hasMedia) {
        const media = await msg.downloadMedia();
        return msg.reply(media, undefined, { sendMediaAsSticker: true });
      }
      return msg.reply('Responde a una imagen con !sticker we');
    } catch (e) {
      return msg.reply('No pude hacer el sticker we');
    }
  }
});

client.initialize();
