// Nav
document.getElementById("menuButton").addEventListener("click", () => {
    menuContainer.classList.toggle("opened");
    menuButton.classList.toggle("active");
});

document.addEventListener("click", (e) => {
    const clickedInsideMenu = menuContainer.contains(e.target);
    const clickedMenuButton = menuButton.contains(e.target);

    if (
        menuContainer.classList.contains("opened") &&
        !clickedInsideMenu &&
        !clickedMenuButton
    ) {
        menuContainer.classList.remove("opened");
        menuButton.classList.remove("active");
    }
});

// Nav generation
const navLinks = ["About Me", "Projects", "Skills", "Experience", "Contact"];
const nav = document.querySelector("nav");

nav.innerHTML = navLinks
    .map(
        (link) => `
  <a href="#${link.toLowerCase().replace(" ", "-")}" class="group relative flex justify-center rounded-md">
    <span class="absolute top-0 left-0 h-full w-0 rounded-md bg-default-hover-bg transition-all duration-100 group-hover:w-full group-focus:outline group-focus:outline-default-text group-active:w-full group-active:bg-default-label-bg group-active:outline-2 group-active:outline-inherit"></span>
    <span class="relative z-10">${link}</span>
  </a>
`,
    )
    .join("");
