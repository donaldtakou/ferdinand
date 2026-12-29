// Add Ferdinand Logistique's real contact details here before publishing.
const BUSINESS_EMAIL = "";
const WHATSAPP_NUMBER = ""; // International format, digits only (example: 2250102030405)

const filterButtons = [...document.querySelectorAll(".filter-button")];
const vehicleCards = [...document.querySelectorAll(".vehicle-card")];
const quoteForm = document.querySelector("#quote-form");
const quoteStatus = document.querySelector("#quote-status");
const newsletterForm = document.querySelector("#newsletter-form");
const newsletterStatus = document.querySelector("#newsletter-status");

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    filterButtons.forEach((item) => item.classList.toggle("is-active", item === button));
    const category = button.dataset.filter;
    vehicleCards.forEach((card) => {
      card.classList.toggle("is-hidden", category !== "all" && card.dataset.category !== category);
    });
  });
});

document.querySelectorAll("[data-request]").forEach((button) => {
  button.addEventListener("click", () => {
    const select = quoteForm.elements.interest;
    const category = button.dataset.request;
    const option = [...select.options].find((item) => item.text.toLowerCase().includes(category.toLowerCase().split(" ")[0]));
    if (option) select.value = option.value;
    document.querySelector("#contact").scrollIntoView({ behavior: "smooth" });
    setTimeout(() => quoteForm.elements.name.focus({ preventScroll: true }), 450);
  });
});

document.querySelector(".menu-toggle").addEventListener("click", (event) => {
  const button = event.currentTarget;
  const nav = document.querySelector(".main-nav");
  const isOpen = button.getAttribute("aria-expanded") === "true";
  button.setAttribute("aria-expanded", String(!isOpen));
  button.setAttribute("aria-label", isOpen ? "Ouvrir le menu" : "Fermer le menu");
  nav.classList.toggle("is-open", !isOpen);
});

document.querySelectorAll(".main-nav a").forEach((link) => link.addEventListener("click", () => {
  document.querySelector(".main-nav").classList.remove("is-open");
  document.querySelector(".menu-toggle").setAttribute("aria-expanded", "false");
}));

function composeMessage(fields, kind) {
  const values = Object.fromEntries(new FormData(fields).entries());
  if (kind === "quote") {
    return `Bonjour Ferdinand Logistique,\n\nJe souhaite être recontacté(e) au sujet de : ${values.interest}.\n\nNom : ${values.name}\nE-mail : ${values.email}\nPays de destination : ${values.country}\nDétails : ${values.details || "À préciser"}\n\nMerci.`;
  }
  return `Bonjour Ferdinand Logistique,\n\nJe souhaite m'inscrire à votre newsletter avec l'adresse ${values.email}.`;
}

function sendOrExplain(message, status, subject) {
  status.classList.remove("is-error", "is-success");
  if (WHATSAPP_NUMBER) {
    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
    status.textContent = "Votre demande est prête dans WhatsApp. Vérifiez les informations puis envoyez le message.";
    status.classList.add("is-success");
    return;
  }
  if (BUSINESS_EMAIL) {
    window.location.href = `mailto:${BUSINESS_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
    status.textContent = "Votre application e-mail s’ouvre avec le message préparé. Il reste à l’envoyer.";
    status.classList.add("is-success");
    return;
  }
  status.textContent = "Le formulaire est prêt. Ajoutez le numéro WhatsApp ou l’adresse e-mail de l’entreprise dans script.js pour recevoir les demandes.";
  status.classList.add("is-error");
}

quoteForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sendOrExplain(composeMessage(quoteForm, "quote"), quoteStatus, "Demande de devis — Ferdinand Logistique");
});

newsletterForm.addEventListener("submit", (event) => {
  event.preventDefault();
  newsletterStatus.classList.remove("is-error", "is-success");
  if (!BUSINESS_EMAIL) {
    newsletterStatus.textContent = "Ajoutez l’adresse e-mail de l’entreprise dans script.js pour recevoir les demandes d’inscription.";
    newsletterStatus.classList.add("is-error");
    return;
  }
  window.location.href = `mailto:${BUSINESS_EMAIL}?subject=${encodeURIComponent("Inscription newsletter — Ferdinand Logistique")}&body=${encodeURIComponent(composeMessage(newsletterForm, "newsletter"))}`;
  newsletterStatus.textContent = "Votre application e-mail s’ouvre avec la demande d’inscription préparée. Il reste à l’envoyer.";
  newsletterStatus.classList.add("is-success");
});

document.querySelector("#year").textContent = new Date().getFullYear();
