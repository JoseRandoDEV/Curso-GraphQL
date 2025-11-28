import express from "express";
import bodyParser from "body-parser";
import { ApolloServer } from "@apollo/server";
import { expressMiddleware } from "@apollo/server/express4";
import { ApolloServerPluginDrainHttpServer } from "@apollo/server/plugin/drainHttpServer";
import { makeExecutableSchema } from "@graphql-tools/schema";
import { useServer } from "graphql-ws/use/ws";
import { createServer } from "http";
import { WebSocketServer } from "ws";
import { PubSub } from "graphql-subscriptions";
import mongoose from "mongoose";
import CommentMongoose from "./models/Comment.js";
const MONGOODB = "mongodb+srv://joseandresrando_db_user:JoseCapoPro@curso-graph.k36ldzp.mongodb.net/?retryWrites=true&w=majority&appName=curso-graph";
const port = 4000;
const typeDefs = `
    type Comment {
        name: String!
        endDate: String!
    }
    type Query {
        getComment(ID: ID!): Comment
    }
    type Mutation {
        createComment(name: String!): String!
    }
    type Subscription {
        commentCreated: Comment!
    }
`;
const pubSub = new PubSub();
const resolvers = {
    Query: {
        getComment: async (_, { id }) => await CommentMongoose.findById(id)
    },
    Subscription: {
        commentCreated: {
            subscribe: () => pubSub.asyncIterableIterator('COMMENT_CREATED')
        }
    },
    Mutation: {
        async createComment(_, { name }) {
            const endDate = new Date().toDateString();
            const newComment = new CommentMongoose({
                name: name,
                endDate: endDate
            });
            const response = await newComment.save();
            pubSub.publish('COMMENT_CREATED', { commentCreated: {
                    name, endDate: endDate
                } });
            return `Comment: ${name} created successfully.`;
        }
    }
};
const schema = makeExecutableSchema({ typeDefs, resolvers });
const app = express();
const httpServer = createServer(app);
const wsServer = new WebSocketServer({
    server: httpServer,
    path: "/graphql"
});
const wsServerCleanup = useServer({ schema }, wsServer);
const apolloServer = new ApolloServer({
    schema,
    plugins: [
        ApolloServerPluginDrainHttpServer({ httpServer }),
        {
            async serverWillStart() {
                return {
                    async drainServer() {
                        await wsServerCleanup.dispose();
                    }
                };
            }
        }
    ]
});
await apolloServer.start();
app.use(express.json());
app.use('/graphql', bodyParser.json(), expressMiddleware(apolloServer));
mongoose.set('strictQuery', false);
mongoose.connect(MONGOODB);
httpServer.listen(port, () => {
    console.log(`Server is now running on http://localhost:${port}/graphql`);
});
