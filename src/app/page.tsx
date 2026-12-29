import styles from "./page.module.css";
import Pagination from "../components/Pagination";
import { TableCell, Table, TableRow } from "@/components/Table";
import SearchField from "@/components/Searchfield";
import Link from "next/link";
import { GetAllDialectwords } from "@/actions/dialectwords";
import { getInactiveUserSession } from "@/lib/auth";
import { UserRole } from "@/types/auth";
import SoundButton from "@/components/SoundButton";

type params = {
    searchParams: Promise<{
        query: string;
        page: string;
    }>;
};

export default async function Home({ searchParams }: params) {
    const { query = "", page = "1" } = await searchParams;
    const res = await GetAllDialectwords({
        query,
        page: +page,
        pageSize: 10,
    });
    const totalPages = Math.ceil(res.totalResults / 10); // 10 is the pageSize;

    const userSession = await getInactiveUserSession();

    return (
        <main>
            <div className={styles.tableContainerWrapper}>
                <div>
                    <div className={styles.tableContainer}>
                        <SearchField />
                        <Pagination page={+page} totalPages={totalPages} />
                        <Table
                            headerColumns={["Dialekt", "Ljudfil", "Svenska", "Användare"]}
                            title="Ordlista"
                            actions={
                                userSession && (
                                    <>
                                        {userSession.role === UserRole.enum.admin && (
                                            <Link
                                                href="/adminView"
                                                className="btn primary">
                                                Adminvy
                                            </Link>
                                        )}
                                        <Link href="/addWord" className="btn primary">
                                            Lägg till ord
                                        </Link>
                                    </>
                                )
                            }>
                            {res.rawData.map((item) => (
                                <TableRow key={item.id}>
                                    <TableCell>{item.word}</TableCell>
                                    <TableCell>
                                        {item.fileName && (
                                            <SoundButton filename={item.fileName} />
                                        )}
                                    </TableCell>
                                    <TableCell>{item.nationalWord}</TableCell>
                                    <TableCell>{item.userName}</TableCell>
                                </TableRow>
                            ))}
                        </Table>
                    </div>
                    <Pagination page={+page} totalPages={totalPages} />
                </div>
            </div>
        </main>
    );
}
