import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { Home } from "./pages/Home";
import { Politicos } from "./pages/Politicos";
import { PoliticoPerfil } from "./pages/PoliticoPerfil";
import { Projetos } from "./pages/Projetos";
import { Obras } from "./pages/Obras";
import { NotFound } from "./pages/NotFound";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/politicos" element={<Politicos />} />
          <Route path="/politicos/:slug" element={<PoliticoPerfil />} />
          <Route path="/projetos" element={<Projetos />} />
          <Route path="/obras" element={<Obras />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}