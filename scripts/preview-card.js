const fs = require("node:fs");
const path = require("node:path");
const { renderApplicationCard } = require("../src/application-card");

const longExperience = "Играю в проект два года, начинал на другом сервере. Состоял в семье «Волковы» около восьми месяцев: занимался контрактами и поставками, помогал новичкам разобраться с правилами. Ушёл, когда состав начал распадаться — часть людей перестала заходить в игру. Ещё был опыт в небольшой семейной группе из шести человек, там отвечал за переговоры с другими семьями. Конфликтов и блокировок не было, репутация чистая.";
const longReason = "Хочу играть с адекватными людьми, которые не бросают начатое. У вас видно организованный состав: есть правила, активности и свои традиции — именно этого не хватало в прошлой семье. Готов помогать на контрактах, участвовать в семейных выездах и подменять кого-то, если человек не может зайти. Микрофон есть, Discord включаю каждый вечер, в выходные могу быть дольше. Готов менять фамилию и ник по форме, как указано в требованиях. Если нужно собеседование голосом — в любое удобное для состава время.";

async function main() {
  const variants = [
    {
      file: "card-open.png",
      application: {
        number: 1,
        status: "open",
        createdAt: new Date().toISOString(),
        answers: {
          nickname: "Алексей Миронов | 128391",
          age: "21 год",
          online: "4–5 часов в день",
          experience: longExperience,
          reason: longReason
        }
      }
    },
    {
      file: "card-accepted.png",
      application: {
        number: 12,
        status: "accepted",
        createdAt: new Date(Date.now() - 86400000).toISOString(),
        closedAt: new Date().toISOString(),
        reviewerId: "1577847962674135240",
        handledBy: "1577847962674135240",
        answers: {
          nickname: "Мирон",
          age: "19",
          online: "каждый вечер",
          experience: "Был в семье «Волковы»",
          reason: "Хочу в семью, где играют вместе."
        }
      }
    }
  ];

  for (const variant of variants) {
    const buffer = await renderApplicationCard({
      application: variant.application,
      user: { username: "alexey", displayAvatarURL: () => null },
      reviewerName: variant.application.handledBy ? "Мирон" : null
    });
    const target = path.join(__dirname, variant.file);
    fs.writeFileSync(target, buffer);
    console.log(`${variant.file}: ${buffer.length} байт`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
