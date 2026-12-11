---
"@botozap/cli": patch
---

A CLI passa a pedir o `@botozap/sdk` pela faixa `^` da versão com que sai, e não mais pela versão exata: quem instala a CLI recebe as correções do SDK sem esperar uma versão nova dela (na 0.x, a faixa fica na minor do SDK: `^0.33.0` aceita da 0.33.0 até antes da 0.34.0) (botozap#423).
